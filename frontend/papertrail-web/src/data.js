// Copy and data taken from the Figma design "PaperTrail - UI Design" (website v2).
// Names, contact details and reference numbers are placeholders.

export const img = (name) => `${import.meta.env.BASE_URL}images/${name}`;

export const navLinks = [
  { id: 'documents', label: 'Documents' },
  { id: 'process', label: 'Process' },
  { id: 'about', label: 'About us' },
  { id: 'verify', label: 'Verify' },
  { id: 'contact', label: 'Contact us' },
];

export const assurances = [
  { title: 'Issued by your council', text: 'Requests go to the civil status centre that holds your record.' },
  { title: 'Signed and stamped', text: 'A registrar reviews, signs and stamps every certified copy.' },
  { title: 'Checkable by anyone', text: 'Banks, schools and employers scan the QR code to confirm it.' },
];

export const stages = [
  { word: 'RECEIVED', color: 'blue', text: 'You send the request and pay once, by mobile money or at a counter.' },
  { word: 'CHECKED', color: 'blue', text: 'The council confirms your record and any documents you attached.' },
  { word: 'SIGNED', color: 'blue', text: 'The civil status registrar reviews the copy and signs it.' },
  { word: 'ISSUED', color: 'red', text: 'The stamp is applied. The copy and its QR code reach your phone.' },
];

export const values = [
  { key: 'Accuracy', text: 'Every field comes from a record held by the issuing office.' },
  { key: 'Dignity', text: 'Plain language, in English and French, and no repeated questions.' },
  { key: 'Access', text: 'Works on a basic phone, with a counter option for those offline.' },
];

export const features = [
  { key: 'Apply once', text: 'Pick what happened, such as a birth or a new business. We fill in what the council already holds.' },
  { key: 'You stay in control', text: 'Offices read your record only with your consent, explained in plain language. Every access is logged where you can see it.' },
  { key: 'Signed and stamped copies', text: 'A registrar reviews and signs each copy. It reaches your wallet with a QR code anyone can verify.' },
  { key: 'A console for offices', text: 'Officers get one inbox, the source of every value, and a clear view of which step is slow.' },
];

export const phoneServices = [
  [
    { name: 'National identity card', icon: 'user', tag: 'Online' },
    { name: 'Birth certificate', icon: 'file', tag: 'Online' },
  ],
  [
    { name: 'Land title', icon: 'pin', tag: 'Online' },
    { name: 'Location permit', icon: 'home', tag: 'Online' },
  ],
];

export const team = [
  { name: 'Robert Maël Amagna Tchounkeu', monogram: 'RM', photo: null },
  { name: 'Co-founder name', photo: null },
  { name: 'Co-founder name', photo: null },
  { name: 'Co-founder name', photo: null },
  { name: 'Co-founder name', photo: null },
];

export const records = {
  'PT-2026-004871': { status: 'valid', doc: 'Birth certificate', by: 'Civil status centre, Yaoundé I', signed: 'Registrar M. Atangana' },
  'PT-2026-004790': { status: 'revoked', doc: 'Residence certificate', by: 'Civil status centre, Yaoundé I', signed: 'Registrar M. Atangana' },
};

export const contactInfo = [
  ['Write to us', 'hello@papertrail.example'],
  ['Call us', '+237 6 00 00 00 00'],
  ['Visit us', 'Yaoundé, Centre Region'],
  ['Opening hours', 'Monday to Friday, 8:00 to 16:00'],
];

export const footerCols = [
  { title: 'Documents', links: ['National identity card', 'Birth certificate', 'Land title', 'Location permit'] },
  { title: 'Company', links: ['About us', 'Contact us', 'For councils', 'Press'] },
  { title: 'Help', links: ['Verify a document', 'Track a request', 'Privacy', 'Terms'] },
];
