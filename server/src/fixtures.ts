/**
 * SEED DATA — READ BEFORE EDITING
 *
 * PLACES: well-known public Accra landmarks with APPROXIMATE coordinates
 *   (data_source 'reference', coord_precision 'approximate'). Good enough for search and
 *   "stops near here", not for pinpointing a boarding bay.
 *
 * STOPS, ROUTES, FARES, TRANSFER LINKS: DEVELOPMENT FIXTURES ONLY
 *   (data_source 'dev_fixture', verification_status 'unverified').
 *   They are plausible shapes used to exercise the planner and UI. They are NOT surveyed
 *   trotro operations: stop positions, the sequence of stops, inscriptions, mate calls and
 *   fares have not been verified on the ground. The API excludes them entirely when
 *   MATE_DATA_MODE=production, and the app labels every journey built on them as sample data.
 *
 *   Replace them with field-surveyed data (data_source 'field_survey') before launch.
 */

export interface PlaceSeed {
  id: string;
  name: string;
  kind: 'landmark' | 'neighbourhood' | 'market' | 'hospital' | 'school' | 'station' | 'junction' | 'transport_hub';
  lat: number;
  lng: number;
  area?: string;
  /** [alias, kind, lang?] */
  aliases: Array<[string, 'official' | 'local' | 'abbreviation' | 'misspelling', string?]>;
}

export const PLACES: PlaceSeed[] = [
  { id: 'circle', name: 'Kwame Nkrumah Interchange', kind: 'transport_hub', lat: 5.5700, lng: -0.2163, area: 'Adabraka',
    aliases: [['Kwame Nkrumah Circle', 'official'], ['Circle', 'local'], ['Nkrumah Circle', 'local'], ['Kwame Nkrumah Interchange', 'official']] },
  { id: 'kaneshie', name: 'Kaneshie Market', kind: 'market', lat: 5.5653, lng: -0.2370, area: 'Kaneshie',
    aliases: [['Kaneshie', 'local'], ['Kaneshie Market Complex', 'official'], ['Kanishie', 'misspelling']] },
  { id: '37-military-hospital', name: '37 Military Hospital', kind: 'hospital', lat: 5.5866, lng: -0.1838, area: 'Airport Residential',
    aliases: [['37', 'local'], ['Military Hospital', 'local'], ['37 Hospital', 'local'], ['Thirty Seven', 'local']] },
  { id: 'accra-central', name: 'Accra Central (Tema Station)', kind: 'transport_hub', lat: 5.5487, lng: -0.2063, area: 'Accra Central',
    aliases: [['Tema Station', 'local'], ['Accra Central', 'official'], ['Central', 'local'], ['Tema Stn', 'abbreviation']] },
  { id: 'makola', name: 'Makola Market', kind: 'market', lat: 5.5467, lng: -0.2097, area: 'Accra Central',
    aliases: [['Makola', 'local'], ['Makola Market', 'official']] },
  { id: 'legon', name: 'University of Ghana', kind: 'school', lat: 5.6506, lng: -0.1869, area: 'Legon',
    aliases: [['Legon', 'local'], ['UG', 'abbreviation'], ['University of Ghana, Legon', 'official']] },
  { id: 'madina', name: 'Madina', kind: 'neighbourhood', lat: 5.6730, lng: -0.1660, area: 'Madina',
    aliases: [['Madina Market', 'local'], ['Madina Station', 'local']] },
  { id: 'accra-mall', name: 'Accra Mall', kind: 'landmark', lat: 5.6224, lng: -0.1736, area: 'Tetteh Quarshie',
    aliases: [['Accra Mall', 'official'], ['The Mall', 'local']] },
  { id: 'tetteh-quarshie', name: 'Tetteh Quarshie Interchange', kind: 'junction', lat: 5.6180, lng: -0.1765, area: 'Tetteh Quarshie',
    aliases: [['Tetteh Quarshie', 'local'], ['TQ', 'abbreviation'], ['Tetteh Quarshie Circle', 'local']] },
  { id: 'achimota', name: 'Achimota', kind: 'neighbourhood', lat: 5.6140, lng: -0.2290, area: 'Achimota',
    aliases: [['Achimota Station', 'local'], ['Achimota Mall', 'local']] },
  { id: 'lapaz', name: 'Lapaz', kind: 'neighbourhood', lat: 5.6060, lng: -0.2510, area: 'Abeka',
    aliases: [['Abeka Lapaz', 'official'], ['La Paz', 'misspelling']] },
  { id: 'korle-bu', name: 'Korle Bu Teaching Hospital', kind: 'hospital', lat: 5.5367, lng: -0.2270, area: 'Korle Bu',
    aliases: [['Korle Bu', 'local'], ['Korlebu', 'misspelling'], ['KBTH', 'abbreviation']] },
  { id: 'osu', name: 'Osu Oxford Street', kind: 'neighbourhood', lat: 5.5560, lng: -0.1820, area: 'Osu',
    aliases: [['Osu', 'local'], ['Oxford Street', 'local']] },
  { id: 'airport', name: 'Kotoka International Airport', kind: 'transport_hub', lat: 5.6052, lng: -0.1668, area: 'Airport',
    aliases: [['Airport', 'local'], ['KIA', 'abbreviation'], ['Kotoka', 'local']] },
  { id: 'adabraka', name: 'Adabraka', kind: 'neighbourhood', lat: 5.5610, lng: -0.2080, area: 'Adabraka', aliases: [] },
  { id: 'ridge-hospital', name: 'Greater Accra Regional Hospital', kind: 'hospital', lat: 5.5650, lng: -0.1990, area: 'Ridge',
    aliases: [['Ridge Hospital', 'local'], ['Ridge', 'local']] },
  { id: 'nima', name: 'Nima', kind: 'neighbourhood', lat: 5.5830, lng: -0.1960, area: 'Nima', aliases: [] },
  { id: 'kokomlemle', name: 'Kokomlemle', kind: 'neighbourhood', lat: 5.5760, lng: -0.2050, area: 'Kokomlemle', aliases: [['Kokompe', 'misspelling']] },
  { id: 'labadi-beach', name: 'Labadi Beach', kind: 'landmark', lat: 5.5600, lng: -0.1440, area: 'La',
    aliases: [['La Beach', 'local'], ['Labadi', 'local']] },
  { id: 'abossey-okai', name: 'Abossey Okai', kind: 'neighbourhood', lat: 5.5600, lng: -0.2320, area: 'Abossey Okai',
    aliases: [['Abossey Okai Spare Parts', 'local']] },
];

export interface StopSeed {
  id: string;
  name: string;
  kind: 'terminal' | 'roadside';
  lat: number;
  lng: number;
  placeId?: string;
  notes?: string;
}

export const STOPS: StopSeed[] = [
  { id: 'kaneshie-stn', name: 'Kaneshie Station', kind: 'terminal', lat: 5.5662, lng: -0.2362, placeId: 'kaneshie', notes: 'Sample note: lorry park beside the market.' },
  { id: 'abossey-okai-stop', name: 'Abossey Okai', kind: 'roadside', lat: 5.5600, lng: -0.2318, placeId: 'abossey-okai' },
  { id: 'odawna-stop', name: 'Odawna', kind: 'roadside', lat: 5.5690, lng: -0.2235 },
  { id: 'circle-odawna', name: 'Circle (Odawna side)', kind: 'terminal', lat: 5.5703, lng: -0.2185, placeId: 'circle', notes: 'Sample note: west side of the interchange.' },
  { id: 'circle-ring-rd', name: 'Circle (Ring Road side)', kind: 'roadside', lat: 5.5712, lng: -0.2148, placeId: 'circle', notes: 'Sample note: east side, towards Ring Road.' },
  { id: 'kokomlemle-stop', name: 'Kokomlemle', kind: 'roadside', lat: 5.5762, lng: -0.2048, placeId: 'kokomlemle' },
  { id: 'nima-stop', name: 'Nima', kind: 'roadside', lat: 5.5826, lng: -0.1962, placeId: 'nima' },
  { id: '37-stn', name: '37 Station', kind: 'terminal', lat: 5.5885, lng: -0.1852, placeId: '37-military-hospital' },
  { id: 'airport-stop', name: 'Airport Junction', kind: 'roadside', lat: 5.6035, lng: -0.1712, placeId: 'airport' },
  { id: 'accra-mall-stop', name: 'Accra Mall', kind: 'roadside', lat: 5.6212, lng: -0.1748, placeId: 'accra-mall' },
  { id: 'okponglo-stop', name: 'Okponglo', kind: 'roadside', lat: 5.6390, lng: -0.1790 },
  { id: 'legon-stop', name: 'Legon (Main Gate)', kind: 'roadside', lat: 5.6497, lng: -0.1823, placeId: 'legon' },
  { id: 'madina-stn', name: 'Madina Station', kind: 'terminal', lat: 5.6718, lng: -0.1672, placeId: 'madina' },
  { id: 'accra-central-stn', name: 'Tema Station', kind: 'terminal', lat: 5.5492, lng: -0.2058, placeId: 'accra-central' },
  { id: 'korle-bu-stop', name: 'Korle Bu', kind: 'roadside', lat: 5.5381, lng: -0.2262, placeId: 'korle-bu' },
  { id: 'adabraka-stop', name: 'Adabraka', kind: 'roadside', lat: 5.5615, lng: -0.2087, placeId: 'adabraka' },
  { id: 'ridge-stop', name: 'Ridge', kind: 'roadside', lat: 5.5652, lng: -0.1982, placeId: 'ridge-hospital' },
  { id: 'osu-stop', name: 'Osu', kind: 'roadside', lat: 5.5566, lng: -0.1826, placeId: 'osu' },
  { id: 'lapaz-stop', name: 'Lapaz', kind: 'roadside', lat: 5.6064, lng: -0.2502, placeId: 'lapaz' },
  { id: 'achimota-stn', name: 'Achimota Station', kind: 'terminal', lat: 5.6152, lng: -0.2283, placeId: 'achimota' },
];

export interface RouteSeed {
  id: string;
  inscription: string;
  mateCall: string;
  /** What the vehicle shows on the return trip. */
  returnInscription: string;
  returnMateCall: string;
  stops: string[];
  /** Full-route fare range in pesewas (fixture). Omit to model an unknown fare. */
  fare?: [number, number];
}

/** One-directional definitions; the seeder also creates the reverse direction. */
export const ROUTES: RouteSeed[] = [
  { id: 'kaneshie-circle', returnInscription: 'KANESHIE', returnMateCall: 'Kaneshie! Kaneshie!', inscription: 'CIRCLE', mateCall: 'Circle! Circle!', stops: ['kaneshie-stn', 'abossey-okai-stop', 'odawna-stop', 'circle-odawna'], fare: [600, 700] },
  { id: 'circle-37', returnInscription: 'CIRCLE', returnMateCall: 'Circle! Circle!', inscription: '37', mateCall: '37! 37!', stops: ['circle-ring-rd', 'kokomlemle-stop', 'nima-stop', '37-stn'], fare: [600, 700] },
  { id: 'circle-madina', returnInscription: 'CIRCLE', returnMateCall: 'Circle! Circle!', inscription: 'MADINA', mateCall: 'Madina! Madina!', stops: ['circle-ring-rd', 'nima-stop', '37-stn', 'accra-mall-stop', 'okponglo-stop', 'legon-stop', 'madina-stn'], fare: [900, 1100] },
  { id: 'kaneshie-central', returnInscription: 'KANESHIE', returnMateCall: 'Kaneshie!', inscription: 'TEMA STATION', mateCall: 'Station! Tema Station!', stops: ['kaneshie-stn', 'korle-bu-stop', 'accra-central-stn'], fare: [600, 700] },
  { id: 'central-37', returnInscription: 'TEMA STATION', returnMateCall: 'Station! Station!', inscription: '37', mateCall: '37! Thirty-seven!', stops: ['accra-central-stn', 'adabraka-stop', 'ridge-stop', '37-stn'] },
  { id: 'central-osu', returnInscription: 'TEMA STATION', returnMateCall: 'Station!', inscription: 'OSU', mateCall: 'Osu! Osu!', stops: ['accra-central-stn', 'osu-stop'], fare: [500, 600] },
  { id: 'kaneshie-achimota', returnInscription: 'KANESHIE', returnMateCall: 'Kaneshie!', inscription: 'ACHIMOTA', mateCall: 'Achimota!', stops: ['kaneshie-stn', 'lapaz-stop', 'achimota-stn'], fare: [700, 800] },
  { id: 'achimota-madina', returnInscription: 'ACHIMOTA', returnMateCall: 'Achimota!', inscription: 'MADINA', mateCall: 'Madina!', stops: ['achimota-stn', 'okponglo-stop', 'legon-stop', 'madina-stn'], fare: [900, 1000] },
  { id: 'circle-accra-mall', returnInscription: 'CIRCLE', returnMateCall: 'Circle!', inscription: 'ACCRA MALL', mateCall: 'Mall! Accra Mall!', stops: ['circle-ring-rd', '37-stn', 'airport-stop', 'accra-mall-stop'], fare: [800, 900] },
  { id: 'circle-central', returnInscription: 'CIRCLE', returnMateCall: 'Circle!', inscription: 'TEMA STATION', mateCall: 'Station!', stops: ['circle-odawna', 'adabraka-stop', 'accra-central-stn'], fare: [500, 600] },
];

export const TRANSFER_LINKS: Array<{ from: string; to: string; minutes: number; notes: string }> = [
  { from: 'circle-odawna', to: 'circle-ring-rd', minutes: 6, notes: 'Sample: cross under the interchange using the footbridge.' },
];
