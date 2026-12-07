export type Locale = "en" | "te" | "hi";

export interface LocaleMeta {
  code: Locale;
  nativeName: string;
  shortLabel: string;
  englishName: string;
}

export const SUPPORTED_LOCALES: LocaleMeta[] = [
  { code: "en", nativeName: "English", shortLabel: "EN", englishName: "English" },
  { code: "te", nativeName: "తెలుగు", shortLabel: "తె", englishName: "Telugu" },
  { code: "hi", nativeName: "हिन्दी", shortLabel: "हि", englishName: "Hindi" },
];

export interface TranslationDictionary {
  common: {
    appName: string;
    tagline: string;
    signIn: string;
    signOut: string;
    ward: string;
    score: string;
    priority: string;
    priorityScore: string;
    status: string;
    category: string;
    location: string;
    reportedAt: string;
    description: string;
    translationLabel: string;
    loading: string;
    close: string;
    cancel: string;
    save: string;
    search: string;
    notifications: string;
    madeForIndia: string;
  };
  nav: {
    home: string;
    publicMap: string;
    citizenFeed: string;
    howItWorks: string;
    gallery: string;
    publicComplaints: string;
    reportIssue: string;
    dashboard: string;
    map: string;
    issues: string;
    insights: string;
    reports: string;
    about: string;
    features: string;
  };
  language: {
    switchLanguage: string;
    currentLanguage: string;
    translateComplaint: string;
    translating: string;
    translatedTo: string;
    originalText: string;
    hideTranslation: string;
    translationUnavailable: string;
    english: string;
    telugu: string;
    hindi: string;
  };
  statusLabels: {
    reported: string;
    under_review: string;
    assigned: string;
    resolved: string;
    flagged: string;
    pending: string;
    completed: string;
  };
  severityLabels: {
    critical: string;
    high: string;
    medium: string;
    low: string;
    unknown: string;
  };
  categoryLabels: {
    all: string;
    roads: string;
    water: string;
    health: string;
    sanitation: string;
    safety: string;
    electricity: string;
    other: string;
  };
  legend: {
    title: string;
    tooltip: string;
    high: string;
    medium: string;
    low: string;
    resolved: string;
  };
  home: {
    hero: {
      eyebrow: string;
      titleStart: string;
      titleEmphasis: string;
      titleEnd: string;
      subtitle: string;
      ctaReport: string;
      ctaMap: string;
      ctaDashboard: string;
      mapHint: string;
      liveSignals: string;
      activeSignals: string;
      fullMap: string;
      missingKeyPrefix: string;
      missingKeySuffix: string;
    };
    spotlight: {
      eyebrow: string;
      titleStart: string;
      titleEmphasis: string;
      subtitle: string;
      allSignals: string;
      viewFeed: string;
      reportSimilar: string;
      browseAllPrefix: string;
      browseAllSuffix: string;
      statusPrefix: string;
      metricLogged: string;
      metricUrgent: string;
      metricWards: string;
      metricFixed: string;
      pauseStream: string;
      resumeStream: string;
      streamPaused: string;
      streamLive: string;
      sampleLabel: string;
      anonymousLabel: string;
      inspectReport: string;
      prevTrack: string;
      nextTrack: string;
      justNow: string;
      hoursAgoSuffix: string;
      daysAgoSuffix: string;
      priorityIndexLabel: string;
      trackUrgentLabel: string;
      trackCivicLabel: string;
      trackResolvedLabel: string;
      carouselHint: string;
      slideOfLabel: string;
    };
    howItWorks: {
      eyebrow: string;
      titleStart: string;
      titleEmphasis: string;
      subtitle: string;
      stages: {
        id: string;
        number: string;
        label: string;
        headline: string;
        explanation: string;
        actionLabel: string;
        actionHref: string;
      }[];
      voiceTag: string;
      voiceStatus: string;
      voiceCaption: string;
      convergeTag: string;
      convergeStatus: string;
      convergeCaption: string;
      prioritizeTag: string;
      prioritizeStatus: string;
      prioritizeCaption: string;
      verifyTag: string;
      verifyStatus: string;
      verifyCaption: string;
      beforeBadge: string;
      afterFixedBadge: string;
      journey: {
        stepReportLabel: string;
        stepReportTitle: string;
        stepReportDesc: string;
        modeText: string;
        modeVoice: string;
        modePhoto: string;
        voiceLangLabel: string;
        voiceSampleQuoteEn: string;
        voiceSampleQuoteTe: string;
        voiceSampleQuoteHi: string;
        photoGpsTag: string;
        photoCaption: string;
        textFieldLabel: string;
        openReporterCta: string;
        stepUnderstandLabel: string;
        stepUnderstandTitle: string;
        stepUnderstandDesc: string;
        selectSampleHint: string;
        summaryLabel: string;
        keywordsLabel: string;
        severityLabel: string;
        scoreLabel: string;
        reasoningLabel: string;
        stepActionLabel: string;
        stepActionTitle: string;
        stepActionDesc: string;
        queueLabel: string;
        statusPipelineLabel: string;
        statusReported: string;
        statusReview: string;
        statusAssigned: string;
        statusResolved: string;
        openDashboardCta: string;
        openGalleryCta: string;
        activeProofTitle: string;
        beforeAfterSliderLabel: string;
      };
    };
    proof: {
      eyebrow: string;
      titleStart: string;
      titleEmphasis: string;
      subtitle: string;
      openGallery: string;
      beforeLabel: string;
      afterLabel: string;
      verifiedSuffix: string;
      dragHint: string;
      cases: {
        id: string;
        title: string;
        category: string;
        ward: string;
        confidence: number;
        summary: string;
      }[];
    };
    manifesto: {
      eyebrow: string;
      titleStart: string;
      titleEmphasis: string;
      subtitle: string;
      svgIndividualVoices: string;
      svgCollectiveSignal: string;
      svgVerifiedAction: string;
    };
    signature: {
      quoteLine1: string;
      quoteLine2: string;
      quoteLine3: string;
      attribution: string;
      scrollHint: string;
      chapters: {
        id: string;
        label: string;
      }[];
    };
  };
  citizen: {
    feed: {
      title: string;
      demoBadge: string;
      subtitle: string;
      voiceTextReport: string;
      tabAll: string;
      tabPending: string;
      tabResolved: string;
      emptyTitle: string;
      emptyDesc: string;
      reportFirst: string;
      supportIssue: string;
      supported: string;
      allCategories: string;
    };
    newForm: {
      title: string;
      subtitle: string;
      aiDemoBadge: string;
      quickPresetsTitle: string;
      preset1Label: string;
      preset2Label: string;
      preset3Label: string;
      whatIsIssue: string;
      typeOrRecord: string;
      placeholderDescription: string;
      recordingNotice: string;
      transcribedDefault: string;
      transcribedDone: string;
      liveVoicePrefix: string;
      presetAppliedPrefix: string;
      whereIsIt: string;
      useCurrentLocation: string;
      addressPlaceholder: string;
      wardLabel: string;
      selectWard: string;
      addPhotos: string;
      tapUpload: string;
      photoLimitHint: string;
      submitBtn: string;
      submittingBtn: string;
      footerNote: string;
      fileSizeAlert: string;
      validationDescription: string;
      validationAddress: string;
      validationWard: string;
    };
  };
  mapPage: {
    noIssues: string;
    dbError: string;
    expandView: string;
    collapseView: string;
  };
  mp: {
    dashboard: {
      insightsTitle: string;
      geminiBadge: string;
      clustering: string;
      noRecommendations: string;
      recentIssues: string;
      viewAll: string;
      fallbackTitle: string;
      fallbackSubtitlePrefix: string;
      fallbackSubtitleSuffix: string;
      fallbackTip: string;
    };
    issues: {
      title: string;
      demoActive: string;
      subtitle: string;
      searchPlaceholder: string;
      noIssuesTitle: string;
      noIssuesDesc: string;
      colDetails: string;
      colLocation: string;
      colScore: string;
      colStatus: string;
      colActions: string;
      resolveBtn: string;
      completedText: string;
      reportedOn: string;
    };
    insights: {
      title: string;
      subtitle: string;
      activeRecs: string;
      noActiveRecs: string;
      noActiveRecsDesc: string;
      weeklySummary: string;
      weekOf: string;
      majorIssues: string;
      recommendedActions: string;
      noSummary: string;
      refreshAnalysis: string;
      analyzing: string;
      topAffectedAreas: string;
    };
    reports: {
      title: string;
      subtitle: string;
      standardReports: string;
      monthlyTitle: string;
      monthlyDesc: string;
      exportPdf: string;
      criticalTitle: string;
      criticalDesc: string;
      rawCsvTitle: string;
      rawCsvDesc: string;
      downloadCsv: string;
      customReport: string;
      dateRange: string;
      specificWard: string;
      allWards: string;
      category: string;
      allCategories: string;
      generate: string;
      modalTitle: string;
      modalBody1: string;
      modalBody2: string;
      modalBtn: string;
      dateOptions: string[];
      categoryOptions: string[];
      printReport: string;
      exportedPrefix: string;
      exportedRowsSuffix: string;
      livePreviewTitle: string;
    };
    login: {
      title: string;
      subtitle: string;
      quickAccessTitle: string;
      enterDemo: string;
      officialEmail: string;
      password: string;
      signInCredentials: string;
      signingIn: string;
    };
  };
  myComplaints: {
    title: string;
    subtitle: string;
    noFound: string;
    noneYet: string;
    reportAction: string;
    filterAll: string;
    filterPending: string;
    filterResolved: string;
    noFilterMatch: string;
    unknownDate: string;
  };
  notifications: {
    title: string;
    subtitle: string;
    resolvedBadge: string;
    fallbackTitle: string;
    viewLiveMap: string;
    emptyTitle: string;
    emptyDesc: string;
    today: string;
    yesterday: string;
    daysAgoSuffix: string;
    recently: string;
  };
  searchPage: {
    title: string;
    subtitle: string;
    placeholder: string;
    cardLocationTitle: string;
    cardLocationDesc: string;
    cardCategoryTitle: string;
    cardCategoryDesc: string;
    cardIdTitle: string;
    cardIdDesc: string;
    noResultsPrefix: string;
  };
  gallery: {
    title: string;
    subtitle: string;
    before: string;
    after: string;
    verified: string;
  };
  profile: {
    roleCitizen: string;
    roleMP: string;
    editProfile: string;
    reported: string;
    resolved: string;
    upvotes: string;
    appearance: string;
    light: string;
    dark: string;
    system: string;
    chooseAvatar: string;
    showFewerAvatars: string;
    moreAvatars: string;
    myComplaints: string;
    signOut: string;
    signOutTitle: string;
    signOutConfirm: string;
    cancel: string;
  };
  howItWorksPage: {
    backToHome: string;
    exploreMap: string;
    citizenFeed: string;
    reportIssue: string;
    voiceLabel: string;
    voiceTranscriptTe: string;
    voiceTranscriptEn: string;
    legendLabels: {
      criticalHigh: string;
      medium: string;
      low: string;
      resolved: string;
    };
    proofLabels: {
      before: string;
      after: string;
      caseRoads: string;
      caseSanitation: string;
      dragHint: string;
      wardLocationRoads: string;
      wardLocationSanitation: string;
    };
    channels: {
      text: string;
      voice: string;
      photo: string;
    };
    aiFields: {
      categoryLabel: string;
      summaryLabel: string;
      locationLabel: string;
      severityLabel: string;
      scoreLabel: string;
      sampleCategory: string;
      sampleSummary: string;
      sampleLocation: string;
      sampleSeverity: string;
    };
    chapters: {
      id: string;
      num: string;
      shortTitle: string;
      title: string;
      teluguSubtitle: string;
      copy: string;
    }[];
    finaleQuote: string;
    finaleCtaReport: string;
    finaleCtaMap: string;
  };
  howItWorksV3: {
    backToHome: string;
    skipToEnd: string;
    scrollHint: string;
    voiceUi: {
      micReady: string;
      listening: string;
      recordedSampleTe: string;
      translatedSample: string;
      attachLocation: string;
      submitReport: string;
      submittedToast: string;
    };
    understandingUi: {
      categoryLabel: string;
      summaryLabel: string;
      locationLabel: string;
      severityLabel: string;
      sampleCategory: string;
      sampleSummary: string;
      sampleLocation: string;
      sampleSeverity: string;
    };
    deskUi: {
      workspaceLabel: string;
      groupedReportsSuffix: string;
      priorityLabel: string;
      row2Title: string;
      row2Category: string;
      row3Title: string;
      row3Category: string;
    };
    actionUi: {
      trackingLabel: string;
      stepPrefix: string;
    };
    notificationUi: {
      toastTitle: string;
      toastBody: string;
      beforeLabel: string;
      afterLabel: string;
    };
    chapters: {
      id: string;
      num: string;
      shortTitle: string;
      headline: string;
      teluguLine: string;
      supportingCopy: string;
    }[];
    finaleMotto: string;
    humanSupportsNote: string;
    finaleCtaReport: string;
    finaleCtaMap: string;
  };
}
