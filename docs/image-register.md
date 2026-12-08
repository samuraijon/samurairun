# Image register

All photographs are locally hosted under `public/images/census/`. The machine-readable copy is
`src/census/image-registry.json`; the public credits page is `#/credits`. No image is hotlinked.

| Use | File stem | Photographer | Licence | Source (Wikimedia Commons) | Changes |
|---|---|---|---|---|---|
| Hero | `hero-start-v2` | R. Henrik Nilsson | CC BY 4.0 | [Tapijn parkrun, Maastricht](https://commons.wikimedia.org/wiki/File:Start_at_Tapijn_parkrun_Maastricht_the_Netherlands_August_10_2024.jpg) | Cropped to 16:9, resized, lightly colour-graded |
| §1 archive | `plate-archive` | Samuel Zeller | CC0 | [Archive storage](https://commons.wikimedia.org/wiki/File:Archive_storage_(Unsplash).jpg) | Cropped to 3:2, resized, lightly colour-graded |
| §2 Saturday | `plate-crowd` | Chuq | CC BY-SA 4.0 | [Launceston parkrun, January 2025](https://commons.wikimedia.org/wiki/File:Launceston_parkrun,_January_2025_01.jpg) | Cropped to 3:2, resized, lightly colour-graded |
| §4 weather | `plate-rain` | Stephen and Helen Jones | CC BY-SA 2.0 | [Great Field Coronation parkrun](https://commons.wikimedia.org/wiki/File:Near_Parking_Spaces_-_Great_Field_Coronation_parkrun_(52874646522).jpg) | Cropped to 3:2, resized, lightly colour-graded |
| §5 calendar | `plate-sunrise` | Jakub Kriz | CC0 | [Sunrise over a meadow](https://commons.wikimedia.org/wiki/File:Sunrise_over_a_meadow_(Unsplash).jpg) | Cropped to 3:2, resized, lightly colour-graded |
| §8 checking | `plate-library` | Gwyneth Perry | CC0 | [Library book stacks](https://commons.wikimedia.org/wiki/File:Library_book_stacks.jpg) | Cropped to 3:2, resized, lightly colour-graded |
| Season strip · spring | `season-spring` | David Howard | CC BY-SA 2.0 | [Woodfield Park blossom](https://commons.wikimedia.org/wiki/File:Spring_blossom_in_Woodfield_Park,_Kingsbury_-_geograph.org.uk_-_7147365.jpg) | Cropped to 1:1, resized, lightly colour-graded |
| Season strip · summer | `season-summer` | Calistemon | CC BY-SA 4.0 | [Golden Valley Tree Park](https://commons.wikimedia.org/wiki/File:Golden_Valley_Tree_Park_in_summer,_January_2023_01.jpg) | Cropped to 1:1, resized, lightly colour-graded |
| Season strip · autumn | `season-autumn` | Iurie Nistor | CC0 | [Dumitru Rascanu park](https://commons.wikimedia.org/wiki/File:Autumn_path,_Dumitru_Rascanu_park.jpg) | Cropped to 1:1, resized, lightly colour-graded |
| Season strip · winter | `season-winter` | Wilfredo Rodríguez | CC0 | [Quebec City park](https://commons.wikimedia.org/wiki/File:Snow-covered_park_at_night_in_Quebec_City.jpg) | Cropped to 1:1, resized, lightly colour-graded |

## Licence rules

- Allowed: CC0, Public Domain Mark, CC BY 2.0/3.0/4.0, CC BY-SA 2.0/3.0/4.0.
- Not used: NC, ND, “permission required”, or Unsplash uploads after 5 June 2017.
- CC BY-SA adaptations remain under the same licence; the site text is not affected.
- Each caption says “Illustrative; not a census record.” No photograph is presented as evidence.
- No image implies parkrun endorsement. Wide scenes and distant groups are preferred; no child is
  the subject of a photograph.

## Derivatives

Each stem has WebP and JPEG at the widths needed by the layout:

- hero: 960, 1600, 2400 px, 16:9;
- plates: 640, 1024, 1600 px, 3:2;
- season strip: 400, 800 px, 1:1.

Originals are not committed. The derivatives are the published files; the source URL above is
the archival record. `node tools/qa-images.mjs` checks that every registry entry resolves to a
local file, has alt text, credit, licence and source, and stays inside the image budget.
