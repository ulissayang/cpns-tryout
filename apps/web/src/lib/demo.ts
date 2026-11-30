export function getSavedName() {
  return localStorage.getItem("cpns_participant_name") || "";
}
