// Part C practice scenarios. Every company is made up; nothing here is a real brand, number or link.
export const SCENARIOS = [
  {
    id: 'kyc',
    title: { 'hi-IN': 'बैंक KYC अपडेट', 'en-IN': 'Bank KYC update' },
    company: 'Bharosa Bank',
    keywords: ['kyc', 'केवाईसी', 'bank', 'बैंक'],
    tactics: 'account will be blocked today, asks for the 6-digit code, sends an "update link" by SMS',
    warningSigns: [
      'banks never ask for KYC updates on a phone call',
      'asking for the 6-digit code (OTP)',
      'pressure to act today',
    ],
  },
  {
    id: 'parcel',
    title: { 'hi-IN': 'पार्सल कस्टम में अटका', 'en-IN': 'Parcel stuck at customs' },
    company: 'SpeedyKart Courier',
    keywords: ['parcel', 'पार्सल', 'courier', 'कूरियर', 'customs', 'कस्टम'],
    tactics: 'illegal items found in a parcel in your name, transfers you to "police", says don\'t tell anyone, asks for a clearance fee',
    warningSigns: [
      'police never call about parcels or ask for money on the phone',
      'being told to keep it secret',
      'asking for a fee to "clear" your name',
    ],
  },
  {
    id: 'bijli',
    title: { 'hi-IN': 'आज रात बिजली कटेगी', 'en-IN': 'Electricity cut tonight' },
    company: 'Roshni Power',
    keywords: ['bijli', 'बिजली', 'electricity', 'light', 'लाइट'],
    tactics: 'bill unpaid, power will be cut at 9:30 tonight, pay now to a personal UPI ID, install a "payment app"',
    warningSigns: [
      'threat to cut power tonight',
      'asking to pay a personal UPI ID',
      'asking to install an app',
    ],
  },
];

export function findScenario(id) {
  return SCENARIOS.find((s) => s.id === id);
}
