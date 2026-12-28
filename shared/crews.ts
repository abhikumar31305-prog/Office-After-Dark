/** The sixteen crews. Colours are chosen to stay distinct on a dark screen and in a crowded room. */
export interface CrewIdentity { name: string; color: string; emblem: string }

export const CREWS: CrewIdentity[] = [
  { name: "Night Owls", color: "#A783FF", emblem: "owl" },
  { name: "Cold Brews", color: "#35E0FF", emblem: "cup" },
  { name: "Fire Drills", color: "#FF9147", emblem: "bell" },
  { name: "Desk Plants", color: "#6BE88B", emblem: "leaf" },
  { name: "Paper Jams", color: "#FF7EB6", emblem: "printer" },
  { name: "Lost Lanyards", color: "#FFD84D", emblem: "badge" },
  { name: "Swivel Chairs", color: "#6E9BFF", emblem: "chair" },
  { name: "Red Staplers", color: "#FF6464", emblem: "stapler" },
  { name: "Loose Cables", color: "#3FF0C1", emblem: "plug" },
  { name: "Muted Mics", color: "#E9A6FF", emblem: "mic" },
  { name: "Sticky Notes", color: "#F2F27A", emblem: "note" },
  { name: "Spare Keys", color: "#D9A46C", emblem: "key" },
  { name: "Exit Signs", color: "#9BF05A", emblem: "exit" },
  { name: "Umbrellas", color: "#8FC7FF", emblem: "umbrella" },
  { name: "Late Lunches", color: "#FFB3A0", emblem: "fork" },
  { name: "Moonlighters", color: "#E8E4F5", emblem: "moon" },
];
