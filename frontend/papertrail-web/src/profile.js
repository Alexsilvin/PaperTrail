export const REGIONS = ['Adamawa', 'Centre', 'East', 'Far North', 'Littoral', 'North', 'North-West', 'South', 'South-West', 'West'];
export const GENDERS = ['Female', 'Male', 'Other / not specified'];

/** The nine digits of a Cameroonian number, without spaces or country code. */
export const localPhone = (value) => value.replace(/[\s().-]/g, '').replace(/^(\+|00)?237(?=\d{9}$)/, '');
export const isLocalPhone = (value) => /^\d{9}$/.test(localPhone(value));
