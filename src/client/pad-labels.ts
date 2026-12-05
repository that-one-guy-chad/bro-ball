// What each controller button is called on screen. Edit this file to change the names.
//
// Labels are listed by button number, in the browser's "standard" gamepad order:
//   0 bottom face   1 right face   2 left face   3 top face
//   4 left bumper   5 right bumper 6 left trigger 7 right trigger
//   8 back/share    9 start/menu   10 left stick click   11 right stick click
//   12 d-pad up  13 down  14 left  15 right   16 home
// The first family whose `match` hits the controller's id wins. Keep names short (the buttons are small).
// Controllers without the standard layout, and any number past the end of a list, show as "BTN n".

export interface PadFamily {
  name: string;
  match: RegExp;
  labels: string[];
}

export const PAD_FAMILIES: PadFamily[] = [
  {
    name: "PlayStation",
    match: /054c|playstation|dualshock|dualsense|ps[345]/i,
    labels: ["X", "O", "SQ", "TRI", "L1", "R1", "L2", "R2", "SHARE", "OPT", "L3", "R3", "UP", "DOWN", "LEFT", "RIGHT", "PS"],
  },
  {
    // Nintendo puts A on the right and B on the bottom, the reverse of Xbox.
    name: "Nintendo",
    match: /057e|nintendo|switch|joy-?con|pro controller/i,
    labels: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "-", "+", "L3", "R3", "UP", "DOWN", "LEFT", "RIGHT", "HOME"],
  },
  {
    name: "Xbox / generic",
    match: /./,
    labels: ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "VIEW", "MENU", "L3", "R3", "UP", "DOWN", "LEFT", "RIGHT", "HOME"],
  },
];

/** Exact controller ids you want named by hand (copy the id from the controller name line). */
export const PAD_OVERRIDES: Record<string, string[]> = {
  // "Some Odd Pad (Vendor: 1234 Product: abcd)": ["A", "B", "X", "Y"],
};

export function buttonLabel(id: string, mapping: string, n: number): string {
  const list = PAD_OVERRIDES[id] ?? (mapping === "standard" ? PAD_FAMILIES.find((f) => f.match.test(id))?.labels : undefined);
  return list?.[n] ?? "BTN " + n;
}
