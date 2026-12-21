import * as migration_20250923_000738 from "./20250923_000738";
import * as migration_20250924_131937 from "./20250924_131937";
import * as migration_20260624_195826 from "./20260624_195826";
import * as migration_20261011_034331_add_vietnamese_locale from "./20261011_034331_add_vietnamese_locale";
import * as migration_20261204_074243_image_protection from "./20261204_074243_image_protection";
import * as migration_20261205_032533_add_form_to_form_block from "./20261205_032533_add_form_to_form_block";
import * as migration_20261206_100000_add_visible_only_protection_status from "./20261206_100000_add_visible_only_protection_status";
import * as migration_20261206_100412_lookbook_studio from "./20261206_100412_lookbook_studio";
import * as migration_20261207_233056_add_bibae_landing_block from "./20261207_233056_add_bibae_landing_block";
import * as migration_20261208_120000_localize_bibae_landing_vi from "./20261208_120000_localize_bibae_landing_vi";
import * as migration_20261213_164052_add_media_purpose from "./20261213_164052_add_media_purpose";
import * as migration_20261213_172501_new_design_flag from "./20261213_172501_new_design_flag";

export const migrations = [
  {
    up: migration_20250923_000738.up,
    down: migration_20250923_000738.down,
    name: "20250923_000738",
  },
  {
    up: migration_20250924_131937.up,
    down: migration_20250924_131937.down,
    name: "20250924_131937",
  },
  {
    up: migration_20260624_195826.up,
    down: migration_20260624_195826.down,
    name: "20260624_195826",
  },
  {
    up: migration_20261011_034331_add_vietnamese_locale.up,
    down: migration_20261011_034331_add_vietnamese_locale.down,
    name: "20261011_034331_add_vietnamese_locale",
  },
  {
    up: migration_20261204_074243_image_protection.up,
    down: migration_20261204_074243_image_protection.down,
    name: "20261204_074243_image_protection",
  },
  {
    up: migration_20261205_032533_add_form_to_form_block.up,
    down: migration_20261205_032533_add_form_to_form_block.down,
    name: "20261205_032533_add_form_to_form_block",
  },
  {
    up: migration_20261206_100000_add_visible_only_protection_status.up,
    down: migration_20261206_100000_add_visible_only_protection_status.down,
    name: "20261206_100000_add_visible_only_protection_status",
  },
  {
    up: migration_20261206_100412_lookbook_studio.up,
    down: migration_20261206_100412_lookbook_studio.down,
    name: "20261206_100412_lookbook_studio",
  },
  {
    up: migration_20261207_233056_add_bibae_landing_block.up,
    down: migration_20261207_233056_add_bibae_landing_block.down,
    name: "20261207_233056_add_bibae_landing_block",
  },
  {
    up: migration_20261208_120000_localize_bibae_landing_vi.up,
    down: migration_20261208_120000_localize_bibae_landing_vi.down,
    name: "20261208_120000_localize_bibae_landing_vi",
  },
  {
    up: migration_20261213_164052_add_media_purpose.up,
    down: migration_20261213_164052_add_media_purpose.down,
    name: "20261213_164052_add_media_purpose",
  },
  {
    up: migration_20261213_172501_new_design_flag.up,
    down: migration_20261213_172501_new_design_flag.down,
    name: "20261213_172501_new_design_flag",
  },
];
