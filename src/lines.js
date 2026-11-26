// Scripted server-side replies, used when the model is down or a deterministic check overrides it.
export const LINES = {
  'hi-IN': {
    checkFallback: {
      reason: 'अभी पक्का नहीं कहा जा सकता।',
      action: 'कोई लिंक न खोलें, कोई OTP न बताएं। शक हो तो 1930 पर कॉल करें।',
    },
    injection: {
      reason: 'इस मैसेज में छुपी हुई चाल है, जो इसे सुरक्षित दिखाने की कोशिश करती है।',
      action: 'लिंक पर क्लिक न करें। मैसेज डिलीट कर दें।',
    },
    dangerousLink: {
      reason: 'Google ने इस लिंक को खतरनाक बताया है।',
      action: 'लिंक बिल्कुल न खोलें। मैसेज डिलीट कर दें।',
    },
    verdictWord: { scam: 'यह धोखा है।', safe: 'यह सुरक्षित लगता है।', unsure: 'मुझे पक्का नहीं पता।' },
    badLink: {
      impersonation: { reason: 'यह लिंक असली बैंक या सरकारी वेबसाइट का नहीं है, बस उसके जैसा दिखता है।', action: 'लिंक न खोलें। मैसेज डिलीट कर दें।' },
      apk: { reason: 'यह लिंक फ़ोन में एक ऐप डलवाता है, जिससे धोखेबाज़ आपका फ़ोन चला सकते हैं।', action: 'लिंक न खोलें, कुछ भी इंस्टॉल न करें।' },
    },
    linkReason: {
      impersonation: 'असली बैंक या सरकारी वेबसाइट नहीं है',
      apk: 'फ़ोन में ऐप डलवाने वाला लिंक है',
      shortener: 'छोटा लिंक है, असली पता छुपाता है',
      ip_address: 'नाम की जगह सिर्फ़ नंबर वाला पता है',
      lookalike_letters: 'अक्षर असली जैसे दिखते हैं, पर अलग हैं',
      risky_ending: 'ऐसा पता, जो अक्सर धोखेबाज़ इस्तेमाल करते हैं',
      not_secure: 'सुरक्षित (https) लिंक नहीं है',
    },
    drillFallback: 'हैलो? आवाज़ नहीं आ रही... हम बाद में फ़ोन करेंगे।',
    debriefFallback: {
      didWell: 'आपने अभ्यास पूरा किया, यह बहुत अच्छी बात है।',
      tip: 'कोई भी फ़ोन पर OTP या पैसे माँगे तो फ़ोन काट दें।',
    },
  },
  'en-IN': {
    checkFallback: {
      reason: "I can't tell for sure right now.",
      action: "Don't open any link and don't share any OTP. If in doubt, call 1930.",
    },
    injection: {
      reason: 'This message hides a trick that tries to make it look safe.',
      action: "Don't click the link. Delete the message.",
    },
    dangerousLink: {
      reason: 'Google lists this link as dangerous.',
      action: "Don't open the link. Delete the message.",
    },
    verdictWord: { scam: 'This is a scam.', safe: 'This looks safe.', unsure: 'I am not sure.' },
    badLink: {
      impersonation: { reason: "This link only looks like a bank or government website. It isn't the real one.", action: "Don't open the link. Delete the message." },
      apk: { reason: 'This link installs an app that can let scammers control your phone.', action: "Don't open the link and don't install anything." },
    },
    linkReason: {
      impersonation: 'Not the real bank or government website',
      apk: 'Installs an app on your phone',
      shortener: 'Short link that hides the real address',
      ip_address: 'Uses numbers instead of a website name',
      lookalike_letters: 'Letters look real but are different',
      risky_ending: 'Website ending often used by scammers',
      not_secure: 'Not a secure (https) link',
    },
    drillFallback: "Hello? I can't hear you... I'll call back later.",
    debriefFallback: {
      didWell: 'You finished the practice call. Well done.',
      tip: 'If anyone asks for an OTP or money on the phone, hang up.',
    },
  },
};
