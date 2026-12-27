import { formatDate } from './requests.js';

/**
 * Questions asked for each service, following the four intake frames in Figma.
 * Document checklists are not listed here: they come from GET /v1/services.
 * `location` names the answers that make up the request location agents use for routing.
 */
const applicant = [
  { name: 'applicantName', label: 'Legal full name', from: 'fullName', required: true },
  { name: 'applicantDateOfBirth', label: 'Date of birth', from: 'dateOfBirth', type: 'date', required: true },
  { name: 'applicantPlaceOfBirth', label: 'Place of birth', from: 'placeOfBirth', required: true },
];

export const SERVICE_FORMS = {
  national_id: {
    number: 'SVC-01',
    short: 'National ID',
    icon: 'card',
    title: 'National identity card application',
    intro: 'Apply for a first card, a renewal or a replacement, or follow up on an existing enrolment receipt.',
    authority: 'DGSN identification posts. Fingerprints and photo are still taken in person.',
    identityTitle: 'Applicant identity',
    identity: applicant,
    detailsTitle: 'Request and parents',
    fields: [
      { name: 'requestType', label: 'Application category', options: ['First national ID card', 'Renewal', 'Replacement (lost or damaged card)', 'Follow-up on an enrolment receipt'], required: true },
      { name: 'previousNumber', label: 'Previous card or receipt number', placeholder: 'For a renewal or follow-up' },
      { name: 'fatherName', label: 'Father’s full legal name', from: 'fatherName' },
      { name: 'motherName', label: 'Mother’s full legal name', from: 'motherName' },
      { name: 'profession', label: 'Profession or occupation', placeholder: 'e.g. Civil engineer' },
      { name: 'identificationPost', label: 'Preferred identification post', placeholder: 'e.g. Yaoundé Central', required: true },
    ],
    location: ['identificationPost'],
  },
  birth_certificate: {
    number: 'SVC-02',
    short: 'Birth certificate',
    icon: 'file',
    title: 'Birth certificate application',
    intro: 'Declare a birth or ask for a certified copy from the civil registry that holds the record.',
    authority: 'The municipal civil registry holds the official civil-status records.',
    identityTitle: 'Applicant or declarant',
    identity: [
      { name: 'declarantName', label: 'Declarant full name', from: 'fullName', required: true },
      { name: 'relationship', label: 'Relationship to the person', options: ['Self', 'Parent', 'Legal guardian', 'Other relative'], required: true },
      { name: 'contactPhone', label: 'Contact phone', from: 'phone', type: 'tel', required: true },
    ],
    detailsTitle: 'Birth and civil registry',
    fields: [
      { name: 'requestType', label: 'Request type', options: ['First birth certificate', 'Certified copy', 'Late declaration'], required: true },
      { name: 'registryMunicipality', label: 'Civil registry municipality', placeholder: 'e.g. Yaoundé VI', required: true },
      { name: 'childName', label: 'Full name on the certificate', required: true },
      { name: 'birthFacility', label: 'Hospital or maternity centre', placeholder: 'e.g. Yaoundé Central Maternity' },
      { name: 'birthDate', label: 'Date of birth', type: 'date', required: true },
      { name: 'birthTime', label: 'Time of birth', type: 'time' },
      { name: 'father', label: 'Father’s full name and profession', placeholder: 'e.g. Oumarou Bello, accountant' },
      { name: 'mother', label: 'Mother’s full name and profession', placeholder: 'e.g. Aissatou Fadimatou, teacher' },
    ],
    location: ['registryMunicipality'],
  },
  land_title: {
    number: 'SVC-03',
    short: 'Land title',
    icon: 'landmark',
    title: 'Land title and land record request',
    intro: 'Apply for a land title, transfer a parcel or ask for an official extract from the land registry.',
    authority: 'The regional land registry and cadastre. A parcel reference is required.',
    identityTitle: 'Applicant identity',
    identity: applicant,
    detailsTitle: 'Property and parcel',
    fields: [
      { name: 'requestType', label: 'Request type', options: ['New land title registration', 'Parcel transfer', 'Land record extract'], required: true },
      { name: 'acquisition', label: 'How the land was acquired', options: ['Purchase or deed of sale', 'Inheritance', 'Customary ownership', 'Government allocation', 'Gift'], required: true },
      { name: 'municipality', label: 'Region and municipality', placeholder: 'e.g. Centre, Yaoundé VI', required: true },
      { name: 'parcel', label: 'Quarter or parcel reference', placeholder: 'e.g. Biyem-Assi, Lot 412-B', required: true },
      { name: 'surfaceArea', label: 'Approximate surface area (m²)', type: 'number', placeholder: 'e.g. 650', required: true },
      { name: 'coordinates', label: 'GPS or boundary coordinates', placeholder: 'e.g. 3.8480° N, 11.5021° E' },
    ],
    location: ['municipality', 'parcel'],
  },
  location_permit: {
    number: 'SVC-04',
    short: 'Building permission',
    icon: 'home',
    title: 'Location and building permission',
    intro: 'Ask permission to open or build a shop, business premises, house or other building in your municipality.',
    authority: 'The municipal council and its urban planning office. A site location is required.',
    identityTitle: 'Applicant identity',
    identity: applicant,
    detailsTitle: 'Premises and site',
    fields: [
      { name: 'premises', label: 'Type of premises', options: ['Shop or commercial premises', 'House or residential building', 'Other building'], required: true },
      { name: 'requestType', label: 'Permission type', options: ['New construction', 'Shop or business location', 'Extension or renovation', 'Change of use'], required: true },
      { name: 'municipality', label: 'Region and municipality', placeholder: 'e.g. Littoral, Douala V', required: true },
      { name: 'site', label: 'Site address or plot reference', placeholder: 'e.g. Makepe, Parcel 88-A', required: true },
      { name: 'floorArea', label: 'Estimated floor area and storeys', placeholder: 'e.g. 240 m², 2 storeys' },
      { name: 'activity', label: 'Intended activity or use', placeholder: 'e.g. Retail pharmacy', required: true },
    ],
    location: ['municipality', 'site'],
  },
};

/** The stored answers as [label, value] pairs, in form order. Older requests may hold other keys. */
export function answersFor(serviceCode, details) {
  const form = SERVICE_FORMS[serviceCode];
  const fields = [...(form?.identity || []), ...(form?.fields || [])];
  const known = fields.map(({ name, label, type }) => [label, type === 'date' ? formatDate(details?.[name]) : details?.[name]]);
  const other = Object.entries(details || {}).filter(([name]) => !fields.some((field) => field.name === name));
  return [...known, ...other].filter(([, value]) => value !== undefined && value !== null && value !== '');
}
