import React from 'react';

// UCI bruger egne landekoder. Flagene i public/flags hedder efter ISO-koden.
const ISO = {
  AFG: 'AF', ALB: 'AL', ALG: 'DZ', AND: 'AD', ANG: 'AO', ANT: 'AG', ARG: 'AR', ARM: 'AM', AUS: 'AU', AUT: 'AT',
  AZE: 'AZ', BAH: 'BS', BAN: 'BD', BAR: 'BB', BDI: 'BI', BEL: 'BE', BEN: 'BJ', BER: 'BM', BIH: 'BA', BIZ: 'BZ',
  BLR: 'BY', BOL: 'BO', BOT: 'BW', BRA: 'BR', BRN: 'BH', BUL: 'BG', BUR: 'BF', CAN: 'CA', CAY: 'KY', CHI: 'CL',
  CHN: 'CN', CIV: 'CI', CMR: 'CM', COD: 'CD', COL: 'CO', COM: 'KM', CPV: 'CV', CRC: 'CR', CRO: 'HR', CUB: 'CU',
  CUR: 'CW', CYP: 'CY', CZE: 'CZ', DEN: 'DK', DMA: 'DM', DOM: 'DO', ECU: 'EC', EGY: 'EG', ERI: 'ER', ESA: 'SV',
  ESP: 'ES', EST: 'EE', ETH: 'ET', FIN: 'FI', FRA: 'FR', GAM: 'GM', GBR: 'GB', GBS: 'GW', GEO: 'GE', GEQ: 'GQ',
  GER: 'DE', GHA: 'GH', GRE: 'GR', GRN: 'GD', GUA: 'GT', GUM: 'GU', GUY: 'GY', HAI: 'HT', HKG: 'HK', HON: 'HN',
  HUN: 'HU', INA: 'ID', IND: 'IN', IRI: 'IR', IRL: 'IE', IRQ: 'IQ', ISL: 'IS', ISR: 'IL', ITA: 'IT', IVB: 'VG',
  JAM: 'JM', JOR: 'JO', JPN: 'JP', KAZ: 'KZ', KEN: 'KE', KGZ: 'KG', KOR: 'KR', KOS: 'XK', KSA: 'SA', LAO: 'LA',
  LAT: 'LV', LBN: 'LB', LCA: 'LC', LES: 'LS', LIE: 'LI', LTU: 'LT', LUX: 'LU', MAC: 'MO', MAD: 'MG', MAR: 'MA',
  MAS: 'MY', MAW: 'MW', MDA: 'MD', MEX: 'MX', MGL: 'MN', MKD: 'MK', MLI: 'ML', MLT: 'MT', MNE: 'ME', MON: 'MC',
  MRI: 'MU', MYA: 'MM', NAM: 'NA', NCA: 'NI', NED: 'NL', NGR: 'NG', NIG: 'NE', NOR: 'NO', NZL: 'NZ', OMA: 'OM',
  PAK: 'PK', PAN: 'PA', PAR: 'PY', PER: 'PE', PHI: 'PH', PLW: 'PW', POL: 'PL', POR: 'PT', PUR: 'PR', QAT: 'QA',
  ROU: 'RO', RSA: 'ZA', RUS: 'RU', RWA: 'RW', SEN: 'SN', SEY: 'SC', SIN: 'SG', SLE: 'SL', SLO: 'SI', SMR: 'SM',
  SRB: 'RS', SSD: 'SS', STP: 'ST', SUI: 'CH', SUR: 'SR', SVK: 'SK', SWE: 'SE', SWZ: 'SZ', SXM: 'SX', SYR: 'SY',
  TAN: 'TZ', THA: 'TH', TJK: 'TJ', TKM: 'TM', TOG: 'TG', TPE: 'TW', TTO: 'TT', TUN: 'TN', TUR: 'TR', UAE: 'AE',
  UGA: 'UG', UKR: 'UA', URU: 'UY', USA: 'US', UZB: 'UZ', VEN: 'VE', VIE: 'VN', VIN: 'VC', ZIM: 'ZW',
};

const names = new Intl.DisplayNames(['da'], { type: 'region' });
export const countryName = (nation) => (ISO[nation] ? names.of(ISO[nation]) : nation && nation !== '***' ? nation : 'Neutral');

// Ryttere uden land hos UCI (***) får et neutralt gråt flag.
export default function Flag({ nation, className = '' }) {
  const label = countryName(nation);
  if (!ISO[nation]) return <span className={`flag flag-neutral ${className}`} role="img" aria-label={label} title={label} />;
  return <img className={`flag ${className}`} src={`/flags/${ISO[nation]}.svg`} alt={label} title={label} loading="lazy" />;
}
