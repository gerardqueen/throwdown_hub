// GRAFT brand imagery. Header images come from GRAFT's own site (graftgyms.com),
// square logos from their Competition Corner event pages. Organisers can replace any of
// these per event in Admin → Event → Details (image / logo URL fields).

const G = "https://graftgyms.com/wp-content/uploads";
const CC = "https://competitioncorner.net/file.aspx/mainFilesystem?Events%2F";

export const GRAFT_LOGO = `${G}/2025/05/graftlogo-e1742988502253.png`;
export const GRAFT_VENUE_PHOTO = `${G}/2021/11/Venue-Wide-Dark-BW-e1779047282662.jpg`;
export const DEFAULT_EVENT_IMAGE = `${G}/2025/08/12.webp`;

export const SERIES_BRAND: Record<string, { imageUrl: string; logoUrl: string }> = {
  "arnold-fitness-games": { imageUrl: `${G}/2025/08/website-event-image-headers.webp`, logoUrl: `${CC}0fu7z4iwkjzx61p0onpedgw51.png` },
  "castle-games": { imageUrl: `${G}/2025/08/2.webp`, logoUrl: `${CC}6fenxbsxiot6y3tn085em5u5e.png` },
  mayhem: { imageUrl: `${G}/2025/08/5.webp`, logoUrl: `${CC}1dvkzz3jb.png` },
  "rep-it-out": { imageUrl: `${G}/2025/08/8.webp`, logoUrl: `${CC}h44etmk8d.14.35_78fbd7bd.jpg` },
  "winter-soldiers": { imageUrl: `${G}/2025/08/7.webp`, logoUrl: `${CC}z7hb1cfat.47.45.jpeg` },
  "graft-hybrid": { imageUrl: `${G}/2025/08/10.webp`, logoUrl: `${CC}2tw5qtqyk.png` },
};

// Per-event header images (otherwise the series image is used)
export const EVENT_IMAGES: Record<string, string> = {
  "castle-games-finals-2027": `${G}/2025/08/3.webp`,
  "castle-games-kids-teens-2027": `${G}/2025/08/4.webp`,
  "graft-hybrid-halifax-dec-2026": `${G}/2025/08/10.webp`,
  "graft-hybrid-halifax-feb-2027": `${G}/2025/08/9.webp`,
  "graft-hybrid-halifax-jul-2027": `${G}/2025/08/14.webp`,
  "graft-hybrid-halifax-dec-2027": `${G}/2025/08/13.webp`,
  "mayhem-fours-2027": `${G}/2025/08/5.webp`,
  "winter-soldiers-fours-2027": `${G}/2025/08/7.webp`,
  "sample-throwdown": `${G}/2025/08/11.webp`,
  "sample-online-qualifier": `${G}/2025/08/12.webp`,
  "sample-finals": `${G}/2025/08/13.webp`,
};
