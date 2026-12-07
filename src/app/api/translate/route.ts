import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

type TargetLocale = "en" | "te" | "hi";

const LANGUAGE_NAMES: Record<TargetLocale, string> = {
  en: "English",
  te: "Telugu (తెలుగు)",
  hi: "Hindi (हिन्दी)",
};

/**
 * Curated exact translations for built-in demo/seed complaints so common sample
 * issues translate accurately and instantaneously across EN / TE / HI even offline.
 */
const CURATED_TRANSLATIONS: Record<
  string,
  Record<TargetLocale, { title: string; description: string }>
> = {
  "Large pothole on main road causing accidents": {
    en: {
      title: "Large pothole on main road causing accidents",
      description:
        "Deep dangerous pothole near Zilla Parishad high school gate. Two wheelers are skidding and traffic is heavily backed up during school hours.",
    },
    te: {
      title: "ప్రధాన రహదారిపై పెద్ద గుంత ప్రమాదాలకు కారణమవుతోంది",
      description:
        "జిల్లా పరిషత్ హైస్కూల్ గేటు వద్ద లోతైన ప్రమాదకర గుంత ఉంది. ద్విచక్ర వాహనాలు జారిపడుతున్నాయి మరియు పాఠశాల సమయాల్లో ట్రాఫిక్ తీవ్రంగా నిలిచిపోతోంది.",
    },
    hi: {
      title: "मुख्य सड़क पर बड़ा गड्ढा दुर्घटनाओं का कारण बन रहा है",
      description:
        "जिला परिषद हाई स्कूल गेट के पास गहरा और खतरनाक गड्ढा है। दोपहिया वाहन फिसल रहे हैं और स्कूल के समय यातायात बुरी तरह जाम हो जाता है।",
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
        "కొండపేట మార్కెట్ ప్రాంతంలో 4 రోజులుగా పారిశుద్ధ్య డబ్బాలను ఖాళీ చేయలేదు. పశువులు చెత్తను చెదరగొడుతున్నాయి మరియు నివాస కాలనీ అంతటా దుర్వాసన వ్యాపిస్తోంది.",
    },
    hi: {
      title: "सड़क पर फैलता उफनता हुआ कचरा डिब्बा",
      description:
        "कोंडापेटा बाज़ार क्षेत्र में 4 दिनों से स्वच्छता डिब्बे खाली नहीं किए गए हैं। आवारा पशु कचरा फैला रहे हैं और पूरी आवासीय कॉलोनी में दुर्गंध फैल रही है।",
    },
  },
  "Broken streetlights leaving lane in total darkness": {
    en: {
      title: "Broken streetlights leaving lane in total darkness",
      description:
        "All streetlights along Lane 4 in Marikavalasa have been dark for over a week. Residents and women feel unsafe walking after 7 PM.",
    },
    te: {
      title: "పగిలిన వీధి దీపాల వల్ల లేన్ పూర్తిగా చీకటిగా మారింది",
      description:
        "మరికవలసలోని లేన్ 4 వెంబడి ఉన్న వీధి దీపాలన్నీ వారం రోజులకు పైగా వెలగడం లేదు. రాత్రి 7 గంటల తర్వాత నడవడానికి నివాసితులు మరియు మహిళలు అభద్రతగా భావిస్తున్నారు.",
    },
    hi: {
      title: "खराब स्ट्रीटलाइट के कारण गली में घोर अंधेरा",
      description:
        "मरीकावलसा की लेन 4 में सभी स्ट्रीटलाइट एक सप्ताह से अधिक समय से बंद हैं। शाम 7 बजे के बाद निवासियों और महिलाओं को चलने में असुरक्षित महसूस होता है।",
    },
  },
  "Drinking water pipeline leak wasting municipal supply": {
    en: {
      title: "Drinking water pipeline leak wasting municipal supply",
      description:
        "Major drinking water pipeline cracked near Beach Road junction. Potable water continuously gushing onto the road since yesterday morning.",
    },
    te: {
      title: "తాగునీటి పైప్‌లైన్ లీక్ వల్ల మున్సిపల్ నీరు వృథా అవుతోంది",
      description:
        "బీచ్ రోడ్ జంక్షన్ వద్ద ప్రధాన తాగునీటి పైప్‌లైన్ పగిలిపోయింది. నిన్న ఉదయం నుండి శుభ్రమైన తాగునీరు నిరంతరాయంగా రోడ్డుపైకి వృథాగా పోతోంది.",
    },
    hi: {
      title: "पेयजल पाइपलाइन रिसाव से नगरपालिका आपूर्ति बर्बाद",
      description:
        "बीच रोड जंक्शन के पास मुख्य पेयजल पाइपलाइन फट गई है। कल सुबह से पीने का पानी लगातार सड़क पर बह रहा है।",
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

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const targetLanguage = body.targetLanguage as TargetLocale;

    if (!description || !["en", "te", "hi"].includes(targetLanguage)) {
      return NextResponse.json(
        { error: "Missing description or invalid targetLanguage" },
        { status: 400 }
      );
    }

    // 1. Check curated exact match first
    const curated = CURATED_TRANSLATIONS[title]?.[targetLanguage];
    if (curated) {
      return NextResponse.json({
        title: curated.title,
        description: curated.description,
        targetLanguage,
        provider: "curated",
      });
    }

    // 2. Call Gemini AI if key is available
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && apiKey !== "your_gemini_api_key" && !apiKey.includes("your_")) {
      try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-4-hydrogen" });

        const prompt = `Translate the following civic complaint into ${LANGUAGE_NAMES[targetLanguage]}.
Rules:
- Preserve proper names of places, landmarks, ward numbers, and IDs naturally (transliterate place names smoothly into the target script if needed, do not invent facts).
- Use clear, respectful, everyday civic language.
- Return ONLY a valid JSON object with keys "title" and "description" (omit markdown fences).

Input Title: ${title || "(none)"}
Input Description: ${description}`;

        const result = await model.generateContent(prompt);
        const rawText = result.response.text().trim().replace(/```json|```/g, "").trim();
        const parsed = JSON.parse(rawText);

        if (parsed && typeof parsed.description === "string") {
          return NextResponse.json({
            title: typeof parsed.title === "string" ? parsed.title : title,
            description: parsed.description,
            targetLanguage,
            provider: "gemini",
          });
        }
      } catch (err) {
        console.warn("Gemini translation fallback triggered:", err);
      }
    }

    // 3. Graceful fallback when Gemini is unavailable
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
