// Well-known investment managers that file 13F with the SEC.
// CIK numbers are SEC filer IDs – the app shows the filer name returned by the SEC,
// so a wrong CIK is visible immediately. Verify / extend this list as needed.
export const INVESTORS = [
  { cik: "0001067983", person: "Warren Buffett", fund: "Berkshire Hathaway", style: { cz: "Hodnotové investování", en: "Value" } },
  { cik: "0001336528", person: "Bill Ackman", fund: "Pershing Square", style: { cz: "Koncentrované portfolio", en: "Concentrated" } },
  { cik: "0001649339", person: "Michael Burry", fund: "Scion Asset Management", style: { cz: "Kontrariánský přístup", en: "Contrarian" } },
  { cik: "0001350694", person: "Ray Dalio", fund: "Bridgewater Associates", style: { cz: "Makro", en: "Macro" } },
  { cik: "0001536411", person: "Stanley Druckenmiller", fund: "Duquesne Family Office", style: { cz: "Makro / růst", en: "Macro / growth" } },
  { cik: "0000921669", person: "Carl Icahn", fund: "Icahn Capital", style: { cz: "Aktivista", en: "Activist" } },
  { cik: "0000949509", person: "Howard Marks", fund: "Oaktree Capital", style: { cz: "Hodnota / úvěry", en: "Value / credit" } },
  { cik: "0001061768", person: "Seth Klarman", fund: "Baupost Group", style: { cz: "Hodnotové investování", en: "Value" } },
  { cik: "0001656456", person: "David Tepper", fund: "Appaloosa", style: { cz: "Oportunistický", en: "Opportunistic" } },
  { cik: "0001709323", person: "Li Lu", fund: "Himalaya Capital", style: { cz: "Hodnotové investování", en: "Value" } },
  { cik: "0001040273", person: "Dan Loeb", fund: "Third Point", style: { cz: "Aktivista", en: "Activist" } },
  { cik: "0001079114", person: "David Einhorn", fund: "Greenlight Capital", style: { cz: "Hodnota / short", en: "Value / short" } },
  { cik: "0001167483", person: "Chase Coleman", fund: "Tiger Global", style: { cz: "Růst / technologie", en: "Growth / tech" } },
  { cik: "0001549575", person: "Mohnish Pabrai", fund: "Dalal Street", style: { cz: "Hodnotové investování", en: "Value" } },
];
