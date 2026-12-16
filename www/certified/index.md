---
aside: true
sidebar: true
layout: doc
---

<style>
  .aside-container {
    position: static !important;
    padding-top: 0 !important;
  }
  @media (max-width: 500px) {
    .ag-paging-page-size {
      display: none;
    }
  }
  @media (min-width: 1280px) {
    .certified-grid {
      /* Keep the grid above VitePress's .aside column, which otherwise takes its clicks */
      position: relative;
      z-index: 1;
      width: 990px;
    }
  }
</style>
<script setup lang="ts">
import "./ag-grid-theme-builder-light.css";
import "./ag-grid-theme-builder-dark.css";
import CertifiedGrid from "./CertifiedGrid.vue";
import { newSites, legacyHijsSites } from "./certifiedSites";
</script>

# Certified Implementations

These are the websites known to support High Impact JS formats, grouped by the library each site runs. Sites in both groups can show high-impact formats, but only sites in the first group run the current, merged highimpact.js library.

None of the listed sites still run the original Advantage library from Madington: the sites that used it have moved to highimpact.js. Publishers still on Advantage can follow [Migrating from Advantage](/docs/migration/from-advantage.md).

For each site, the list shows which formats it supports (Welcome Page, Topscroll, Midscroll, Double Midscroll), its publisher where known, and its country.

::: tip Seeing something incorrect?
If a site is missing, listed in the wrong group, or shows the wrong formats, [open a GitHub issue](https://github.com/high-impact-js/highimpact.js/issues) or tell us in [Slack](https://join.slack.com/t/high-impact-js/shared_invite/zt-2gy6c4z4m-4~pIuwRfe8eqPM5H7iV9MQ), and we will update the list. Running highimpact.js on your own site? See [Get Your Site Listed](#get-your-site-listed).
:::

## New High Impact JS ({{ newSites.length }} sites)

These sites run the merged highimpact.js library. Creatives built for highimpact.js work here as documented, with the caveat below, and new features and fixes reach these sites as publishers update the library.

::: warning Format-agnostic creatives
Creatives that don't name a format, such as those built for the original High Impact JS, only activate a format on sites that map booked ad sizes to formats in their configuration (for example 1×1 to Topscroll and 1×2 to Midscroll). Not every site listed here has that mapping yet. See [the publisher tutorial](/docs/tutorial/publisher.md#install-npm) for the setup.
:::

<CertifiedGrid :sites="newSites" export-name="certified-new-high-impact-js" />

## Legacy High Impact JS ({{ legacyHijsSites.length }} sites)

These sites still run the original High Impact JS library from SeenThis. They support the formats listed, but use the earlier integration. Creatives should target that library's API until the site moves to highimpact.js. See [Migrating from High Impact JS](/docs/migration/from-high-impact-js.md).

<CertifiedGrid :sites="legacyHijsSites" export-name="certified-legacy-high-impact-js" />

## Get Your Site Listed

Running highimpact.js on your site? Open a GitHub issue with details of your integration, and we will review it and add your site to the list.

<button class="primary font-bold py-2 px-4 rounded inline-flex items-center text-xs" onclick="window.open('https://github.com/high-impact-js/highimpact.js/issues', '_blank')">Apply for Certification</button>

## Why Certification Matters

-   Verified quality: a listed site has an integration that has been checked for format support and user experience.
-   Clear expectations: advertisers can see which formats a site supports and which library it runs before they book a campaign.

For questions or help with your integration, join our [Slack channel](https://join.slack.com/t/high-impact-js/shared_invite/zt-2gy6c4z4m-4~pIuwRfe8eqPM5H7iV9MQ).
