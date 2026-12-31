export const USER_COLUMNS = "id, email, role, office_code, full_name, date_of_birth, place_of_birth, gender, phone, region, nationality, mother_name, father_name, email_verified";

export function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    officeCode: user.office_code || null,
    fullName: user.full_name,
    dateOfBirth: user.date_of_birth,
    placeOfBirth: user.place_of_birth,
    gender: user.gender,
    phone: user.phone,
    region: user.region,
    nationality: user.nationality || "Cameroonian",
    motherName: user.mother_name || "",
    fatherName: user.father_name || ""
  };
}
