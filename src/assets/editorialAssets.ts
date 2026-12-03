// src/assets/editorialAssets.ts
// Static ES module imports so Vite bundles all editorial imagery with content hashes into `./dist/assets/`
// instead of referencing unbundled `/src/assets/images/*` strings that 404 on Cloudflare Workers.

import heroBlushModel from './images/hero_blush_model_1795415099897.jpg';
import baseCollectionTee from './images/base_collection_tee_1795415099535.jpg';
import duoStreetwearBanner from './images/duo_streetwear_banner_1795415100300.jpg';
import springSummerLookbook from './images/spring_summer_lookbook_1795415100088.jpg';
import categoryMenMinimal from './images/category_men_minimal_1795415100964.jpg';
import categoryWomenMinimal from './images/category_women_minimal_1795415099710.jpg';
import tshirtModelEditorial from './images/tshirt_model_editorial_1796227739546.jpg';
import hoodieModelEditorial from './images/hoodie_model_editorial_1796227739325.jpg';

export const EDITORIAL_ASSETS = {
  heroModel: heroBlushModel,
  baseTee: baseCollectionTee,
  duoBanner: duoStreetwearBanner,
  springSummer: springSummerLookbook,
  categoryMen: categoryMenMinimal,
  categoryWomen: categoryWomenMinimal,
  tshirtLookbookPoster: tshirtModelEditorial,
  hoodieLookbookPoster: hoodieModelEditorial,
} as const;
