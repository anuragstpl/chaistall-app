// What customers say back when they taste their chai.
const pick = <T,>(a: readonly T[], seed: number) => a[Math.abs(Math.floor(seed)) % a.length];

export const perfect = ["Wah! Perfect.", "Just how I like it.", "Ahh. That's the stuff.", "Best chai in town!", "You're a magician.", "This fixes everything.", "Mmm! Exactly right."];
export const good = ["Nice, thanks!", "Good chai.", "That hits the spot.", "Not bad at all.", "Lovely, thank you."];
export const angry = ["What is this?!", "I'm never coming back.", "My grandmother would cry.", "Bhaiya... no.", "I want my money back. Half of it."];
export const gaveUp = ["Forget it, I'm late!", "Too slow! I'm off.", "I'll get chai somewhere else.", "Never mind!"];
export const remind = ["The usual! You forgot?", "Same as always...", "You don't remember me?", "Arre, my usual!"];

const OFF: Record<string, string[]> = {
  sugar_more: ["Needs more sugar.", "Not sweet enough!", "Bit bitter, this."],
  sugar_less: ["Too sweet!", "Is this syrup?", "Easy on the sugar!"],
  spice: ["That's not what I asked for.", "Wrong chai, I think.", "Where's my masala?"],
  strength_more: ["Too weak! Kadak, I said.", "Make it stronger next time."],
  strength_less: ["Whoa, too strong!", "That's very kadak..."],
  boil_raw: ["It's barely boiled!", "Raw leaves, yuck.", "Boil it properly!"],
  boil_over: ["It tastes burnt!", "Boiled to death.", "Bit scorched, this."],
  cups: ["We asked for more glasses!", "One glass for all of us?"],
  snacks: ["Where's my snack?", "That's not the snack I wanted."],
  kulhad: ["In a kulhad, I said!", "I wanted a clay cup."],
};

/** A reaction to a served brew: what was wrong (the first thing) or how good it was. */
export function reaction(hearts: number, off: string[], dir: { sugar: number; leaves: number }, seed: number): string {
  if (hearts === 3) return pick(perfect, seed);
  const first = off.find((o) => o !== "left");
  if (!first) return hearts === 2 ? pick(good, seed) : pick(angry, seed);
  const key = first === "sugar" ? (dir.sugar < 0 ? "sugar_more" : "sugar_less") : first === "strength" ? (dir.leaves < 0 ? "strength_more" : "strength_less") : first;
  const line = pick(OFF[key] ?? good, seed);
  return hearts === 0 ? `${line} ${pick(angry, seed + 3)}` : line;
}
