export interface Town {
  name: string;
  latitude: number;
  longitude: number;
  major?: boolean;
}

/** Reference points so the map reads as a place. `major` towns also show on the statewide view. */
export const TOWNS: Town[] = [
  { name: 'Nashville', latitude: 36.1627, longitude: -86.7816, major: true },
  { name: 'Memphis', latitude: 35.1495, longitude: -90.049, major: true },
  { name: 'Knoxville', latitude: 35.9606, longitude: -83.9207, major: true },
  { name: 'Chattanooga', latitude: 35.0456, longitude: -85.3097, major: true },
  { name: 'Clarksville', latitude: 36.5298, longitude: -87.3595, major: true },
  { name: 'Jackson', latitude: 35.6145, longitude: -88.8139, major: true },
  { name: 'Murfreesboro', latitude: 35.8456, longitude: -86.3903, major: true },
  { name: 'Spring Hill', latitude: 35.7512, longitude: -86.93 },
  { name: 'Franklin', latitude: 35.9251, longitude: -86.8689 },
  { name: "Thompson's Station", latitude: 35.802, longitude: -86.9114 },
  { name: 'Columbia', latitude: 35.6151, longitude: -87.0353 },
  { name: 'Brentwood', latitude: 36.0331, longitude: -86.7828 },
  { name: 'Nolensville', latitude: 35.9526, longitude: -86.6689 },
  { name: 'Mount Pleasant', latitude: 35.5359, longitude: -87.2003 },
  { name: 'Chapel Hill', latitude: 35.6317, longitude: -86.6939 },
  { name: 'Lewisburg', latitude: 35.4492, longitude: -86.7889 },
  { name: 'Smyrna', latitude: 35.9828, longitude: -86.5186 },
  { name: 'Fairview', latitude: 35.982, longitude: -87.1214 },
  { name: 'Dickson', latitude: 36.077, longitude: -87.3878 },
  { name: 'Shelbyville', latitude: 35.4834, longitude: -86.4603 },
  { name: 'Pulaski', latitude: 35.1998, longitude: -87.0308 },
  { name: 'Lawrenceburg', latitude: 35.2423, longitude: -87.3347 },
  { name: 'Centerville', latitude: 35.779, longitude: -87.467 },
];

/** Towns within reach that the Job Map has no room to label. */
const MORE_TOWNS: Town[] = [
  { name: 'Hendersonville', latitude: 36.3048, longitude: -86.62 },
  { name: 'Gallatin', latitude: 36.3884, longitude: -86.4467 },
  { name: 'Lebanon', latitude: 36.2081, longitude: -86.2911 },
  { name: 'Mount Juliet', latitude: 36.2001, longitude: -86.5186 },
  { name: 'Goodlettsville', latitude: 36.3231, longitude: -86.7133 },
  { name: 'La Vergne', latitude: 36.0156, longitude: -86.5819 },
  { name: 'Antioch', latitude: 36.0601, longitude: -86.6722 },
  { name: 'Hermitage', latitude: 36.1962, longitude: -86.6222 },
  { name: 'Arrington', latitude: 35.8662, longitude: -86.6975 },
  { name: 'College Grove', latitude: 35.7862, longitude: -86.6756 },
  { name: 'Eagleville', latitude: 35.7409, longitude: -86.6489 },
  { name: 'Culleoka', latitude: 35.4829, longitude: -86.9789 },
  { name: 'Hohenwald', latitude: 35.5479, longitude: -87.552 },
  { name: 'Kingston Springs', latitude: 36.102, longitude: -87.115 },
  { name: 'Ashland City', latitude: 36.2742, longitude: -87.0642 },
  { name: 'White House', latitude: 36.4703, longitude: -86.6514 },
  { name: 'Springfield', latitude: 36.5092, longitude: -86.885 },
  { name: 'Portland', latitude: 36.5817, longitude: -86.5164 },
  { name: 'Tullahoma', latitude: 35.362, longitude: -86.2094 },
  { name: 'Manchester', latitude: 35.4817, longitude: -86.0886 },
];

/** Where Boxed2Built sets out from, by town. Never the street address. */
export const HOME_TOWN = TOWNS.find(town => town.name === 'Spring Hill')!;

/** "Mt. Juliet, TN" and "mount juliet" are the same place, and so are both kinds of apostrophe. */
const townKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/,?\s+(tn|tennessee)\.?$/, '')
    .replace(/^mt\.?\s+/, 'mount ')
    .replace(/[^a-z]/g, '');

const byKey = new Map([...TOWNS, ...MORE_TOWNS].map(town => [townKey(town.name), town]));

/** The middle of a town, or null for one not listed here. */
export const findTown = (name: string): Town | null => byKey.get(townKey(name)) ?? null;
