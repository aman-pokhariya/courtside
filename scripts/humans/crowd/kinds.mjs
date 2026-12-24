// The sixteen people the crowd is made of. In the stands everybody gets their
// own clothes and hair colour, so nobody notices that the bodies repeat.
//   age in years; tall in metres; muscle 0..1 and weight 0..1.5 (0.5 = average);
//   belly: how much of a round belly
//   race: how much of each MakeHuman face shape is mixed in
//   photo: the skin photo; tone: the skin colour it is painted in
export const KINDS = [
  { id: 'student', sex: 'male', age: 23, race: { caucasian: 1 }, muscle: 0.55, weight: 0.42, tall: 1.8, photo: 'young_lightskinned_male_diffuse2', tone: '#c99879', hair: 'short', beard: 'stubble' },
  { id: 'athlete', sex: 'male', age: 27, race: { african: 1 }, muscle: 0.8, weight: 0.48, tall: 1.9, photo: 'young_darkskinned_male_diffuse', tone: '#6d4632', hair: 'buzz', beard: 'goatee' },
  { id: 'dad', sex: 'male', age: 47, race: { caucasian: 1 }, muscle: 0.5, weight: 1.35, tall: 1.79, belly: 0.55, photo: 'middleage_lightskinned_male_diffuse', tone: '#cf9e82', hair: 'cap', beard: 'stubble' },
  { id: 'uncle', sex: 'male', age: 44, race: { caucasian: 0.5, asian: 0.2, african: 0.3 }, muscle: 0.45, weight: 0.95, tall: 1.72, belly: 0.4, photo: 'middleage_lightskinned_male_diffuse', tone: '#9a6b4c', hair: 'short', beard: 'mustache' },
  { id: 'grandpa', sex: 'male', age: 74, race: { caucasian: 1 }, muscle: 0.35, weight: 0.75, tall: 1.7, belly: 0.3, photo: 'old_lightskinned_male_diffuse', tone: '#cfa58b', hair: 'thin' },
  { id: 'coder', sex: 'male', age: 26, race: { asian: 1 }, muscle: 0.45, weight: 0.38, tall: 1.73, photo: 'young_lightskinned_male_diffuse3', tone: '#cfa07c', hair: 'fringe' },
  { id: 'boss', sex: 'male', age: 50, race: { african: 1 }, muscle: 0.6, weight: 1.3, tall: 1.84, belly: 0.35, photo: 'middleage_darkskinned_male_diffuse', tone: '#5e3b2a', hair: 'bald', beard: 'full-beard' },
  { id: 'hipster', sex: 'male', age: 31, race: { caucasian: 0.8, african: 0.2 }, muscle: 0.5, weight: 0.5, tall: 1.83, photo: 'young_lightskinned_male_diffuse2', tone: '#b98566', hair: 'beanie', beard: 'full-beard' },
  { id: 'singer', sex: 'female', age: 24, race: { caucasian: 1 }, muscle: 0.45, weight: 0.38, tall: 1.68, photo: 'young_lightskinned_female_diffuse', tone: '#d3a285', hair: 'long' },
  { id: 'dancer', sex: 'female', age: 27, race: { african: 1 }, muscle: 0.55, weight: 0.45, tall: 1.7, photo: 'young_darkskinned_female_diffuse', tone: '#6f4733', hair: 'afro' },
  { id: 'teacher', sex: 'female', age: 46, race: { caucasian: 1 }, muscle: 0.45, weight: 0.95, tall: 1.66, belly: 0.1, photo: 'middleage_lightskinned_female_diffuse', tone: '#d0a088', hair: 'bob' },
  { id: 'gamer', sex: 'female', age: 22, race: { asian: 1 }, muscle: 0.4, weight: 0.35, tall: 1.61, photo: 'young_lightskinned_female_diffuse3', tone: '#d3a583', hair: 'long' },
  { id: 'aunt', sex: 'female', age: 42, race: { african: 0.5, caucasian: 0.5 }, muscle: 0.45, weight: 1.35, tall: 1.65, belly: 0.2, photo: 'middleage_darkskinned_female_diffuse', tone: '#8d5d42', hair: 'bun' },
  { id: 'grandma', sex: 'female', age: 71, race: { caucasian: 1 }, muscle: 0.35, weight: 0.85, tall: 1.58, belly: 0.2, photo: 'old_lightskinned_female_diffuse', tone: '#d2a892', hair: 'curls' },
  { id: 'boy', sex: 'male', age: 13, race: { caucasian: 0.6, african: 0.4 }, muscle: 0.5, weight: 0.45, tall: 1.55, photo: 'young_lightskinned_male_diffuse', tone: '#b57f5f', hair: 'curls' },
  { id: 'girl', sex: 'female', age: 12, race: { caucasian: 0.7, asian: 0.3 }, muscle: 0.5, weight: 0.42, tall: 1.47, photo: 'young_lightskinned_female_diffuse', tone: '#d5a688', hair: 'pony' },
];

// The MakeHuman shapes of a person: { 'macrodetails/...': how much }.
export function bodyRecipe({ sex, age, race, muscle, weight, belly = 0 }) {
  const out = { 'expression/units/caucasian/mouth-open': -0.03, 'stomach/stomach-pregnant-incr': belly }; // lips closed
  const put = (name, share) => { if (Math.abs(share) > 0.001) out[`macrodetails/${name}`] = (out[`macrodetails/${name}`] ?? 0) + share; };
  // The three ages MakeHuman has: a child of 11, 25 years, 90 years.
  const young = age < 25 ? (age - 11) / 14 : (90 - age) / 65;
  const ages = [[age < 25 ? 'child' : 'old', 1 - young], ['young', young]];
  const split = (v) => (v < 0.5 ? [['min', 1 - v * 2], ['average', v * 2]] : [['average', 2 - v * 2], ['max', v * 2 - 1]]);
  for (const [when, share] of ages) {
    for (const [name, part] of Object.entries(race)) put(`${name}-${sex}-${when}`, share * part);
    for (const [m, a] of split(muscle)) for (const [w, b] of split(weight)) put(`universal-${sex}-${when}-${m}muscle-${w}weight`, share * a * b);
  }
  return out;
}
