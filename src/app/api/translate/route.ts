import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, getClientIp } from "@/lib/auth/serverAuth";
import { callGeminiStructuredJson, hasGeminiKey } from "@/lib/gemini/client";

type TargetLocale = "en" | "te" | "hi";

const LANGUAGE_NAMES: Record<TargetLocale, string> = {
  en: "English",
  te: "Telugu (తెలుగు)",
  hi: "Hindi (हिन्दी)",
};

const CURATED_TRANSLATIONS: Record<string, Record<TargetLocale, { title: string; description: string }>> = {
  "Large pothole on main road causing accidents": {
    en: {
      title: "Large pothole on main road causing accidents",
      description:
        "Deep dangerous pothole near Zilla Parishad high school gate. Two wheelers are skidding and traffic is heavily backed up during school hours.",
    },
    te: {
      title: "ప్రధాన రహదారిపై ప్రమాదాలకు కారణమవుతున్న భారీ గుంత",
      description:
        "జిల్లా పరిషత్ హైస్కూల్ గేటు దగ్గర లోతైన ప్రమాదకర గుంత ఉంది. ద్విచక్ర వాహనాలు జారి పడుతున్నాయి మరియు పాఠశాల వేళల్లో ట్రాఫిక్ తీవ్రంగా నిలిచిపోతోంది.",
    },
    hi: {
      title: "मुख्य सड़क पर बड़ा गड्ढा दुर्घटनाओं का कारण बन रहा है",
      description:
        "जिला परिषद हाई स्कूल गेट के पास गहरा और खतरनाक गड्ढा है। दोपहिया वाहन फिसल रहे हैं और स्कूल के समय यातायात जाम हो रहा है।",
    },
  },
  "Overflowing garbage bin spreading onto street": {
    en: {
      title: "Overflowing garbage bin spreading onto street",
      description:
        "Sanitation bins haven't been cleared for 4 days in Kondapeta market area. Stray cattle scattering waste and foul smell spreading across the residential colony.",
    },
    te: {
      title: "వీధిలోకి పొంగిపొర్లుతున్న చెత్త డబ్బా",
      description:
        "కొండపేట మార్కెట్ ప్రాంతంలో 4 రోజులుగా పారిశుధ్య డబ్బాలను శుభ్రం చేయలేదు. వీధిలో చెత్త వ్యాపించి నివాస కాలనీ అంతా దుర్వాసన వస్తోంది.",
    },
    hi: {
      title: "सड़क पर फैलता ओवरफ्लो कचरा डिब्बा",
      description:
        "कोंडापेटा बाजार क्षेत्र में 4 दिनों से सफाई डिब्बे खाली नहीं किए गए हैं। कचरा सड़क पर फैल रहा है और पूरी कॉलोनी में बदबू फैल रही है।",
    },
  },
  "Broken streetlights leaving lane in total darkness": {
    en: {
      title: "Broken streetlights leaving lane in total darkness",
      description:
        "All streetlights along Lane 4 in Marikavalasa have been dark for over a week. Residents and women feel unsafe walking after 7 PM.",
    },
    te: {
      title: "వీధి దీపాలు పగిలిపోయి చీకటిగా మారిన లేన్",
      description:
        "మరికవలసలోని లేన్ 4 లో అన్ని వీధి దీపాలు వారం రోజులుగా పనిచేయడం లేదు. రాత్రి 7 గంటల తర్వాత నడవడానికి నివాసితులు మరియు మహిళలు భయపడుతున్నారు.",
    },
    hi: {
      title: "खराब स्ट्रीटलाइट के कारण गली में घना अंधेरा",
      description:
        "मारिकावलसा की लेन 4 में एक सप्ताह से अधिक समय से सभी स्ट्रीटलाइट खराब हैं। शाम 7 बजे के बाद स्थानीय निवासियों और महिलाओं को चलने में असुरक्षा महसूस हो रही है।",
    },
  },
  "Drinking water pipeline leak wasting municipal supply": {
    en: {
      title: "Drinking water pipeline leak wasting municipal supply",
      description:
        "Major drinking water pipeline cracked near Beach Road junction. Potable water continuously gushing onto the road since yesterday morning.",
    },
    te: {
      title: "తాగునీటి పైప్‌లైన్ లీకేజీ వల్ల మున్సిపల్ నీరు వృథా అవుతోంది",
      description:
        "బీచ్ రోడ్ జంక్షన్ వద్ద ప్రధాన తాగునీటి పైప్‌లైన్ పగిలిపోయింది. నిన్న ఉదయం నుండి శుద్ధమైన తాగునీరు రోడ్డుపై నిరంతరం వృథాగా పోతోంది.",
    },
    hi: {
      title: "पीने के पानी की पाइपलाइन लीकेज से जल आपूर्ति बर्बाद",
      description:
        "बीच रोड जंक्शन के पास मुख्य पेयजल पाइपलाइन टूट गई है। कल सुबह से लगातार पीने का पानी सड़क पर बहकर बर्बाद हो रहा है।",
    },
  },
  "Cleared storm drain overflow after desilting": {
    en: {
      title: "Cleared storm drain overflow after desilting",
      description:
        "Desilted the clogged drainage canal before monsoon rains near Gajuwaka junction. Flow restored and road flooding prevented.",
    },
    te: {
      title: "పూడికతీత తర్వాత తుఫాను డ్రైన్ పొంగిపొర్లడం నివారించబడింది",
      description:
        "గాజువాక జంక్షన్ వద్ద వర్షాకాలానికి ముందే మూసుకుపోయిన డ్రైనేజీ కాలువ పూడిక తీయబడింది. నీటి ప్రవాహం పునరుద్ధరించబడి రోడ్డుపై వరద నివారించబడింది.",
    },
    hi: {
      title: "गाद निकालने के बाद बरसाती नाले का ओवरफ्लो साफ किया गया",
      description:
        "गाजुवाका जंक्शन के पास मानसून से पहले जाम ड्रेनेज नाले की गाद निकाली गई। जल प्रवाह बहाल हुआ और सड़क पर जलभराव रुका।",
    },
  },
};

const TranslationOutputSchema = z.object({
  title: z.string().max(300),
  description: z.string().min(1).max(3200),
});

export async function POST(request: Request) {
  const rl = checkRateLimit(`translate:${getClientIp(request)}`, 35, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await request.json();
    const description =
      typeof body.description === "string" ? body.description.trim().slice(0, 2500) : "";
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 250) : "";
    const targetLanguage = body.targetLanguage as TargetLocale;

    if (!description || !["en", "te", "hi"].includes(targetLanguage)) {
      return NextResponse.json(
        { error: "Missing description or invalid targetLanguage" },
        { status: 400 }
      );
    }

    const curated = CURATED_TRANSLATIONS[title]?.[targetLanguage];
    if (curated) {
      return NextResponse.json({
        title: curated.title,
        description: curated.description,
        targetLanguage,
        provider: "curated",
      });
    }

    if (hasGeminiKey()) {
      try {
        const prompt = `Translate the following civic complaint faithfully into ${LANGUAGE_NAMES[targetLanguage]}.
Rules:
- Input may contain Telugu, Hindi, Indian English, or mixed code-switching. Preserve exact meaning without adding or omitting facts.
- Preserve proper names of streets, localities, wards, and issue IDs (transliterate smoothly if needed).
- Do not fabricate locations or severity claims.

Input Title: ${title || "(none)"}
Input Description: ${description}`;

        const { data, modelUsed } = await callGeminiStructuredJson({
          prompt,
          schema: TranslationOutputSchema,
          jsonSchema: {
            type: "object",
            properties: {
              title: { type: "string" },
              description: { type: "string" },
            },
            required: ["title", "description"],
          },
          timeoutMs: 7000,
        });

        return NextResponse.json({
          title: data.title || title,
          description: data.description,
          targetLanguage,
          provider: modelUsed,
        });
      } catch (err) {
        console.warn("Gemini translation fallback triggered:", err);
      }
    }

    return NextResponse.json({
      title,
      description,
      targetLanguage,
      provider: "fallback",
      unavailable: true,
    });
  } catch {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }
}
