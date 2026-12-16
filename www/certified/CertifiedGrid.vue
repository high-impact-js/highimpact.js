<script setup lang="ts">
import { shallowRef, onBeforeUnmount } from "vue";
import { AgGridVue } from "ag-grid-vue3";
import type { CertifiedSite, Format } from "./certifiedSites";

const props = defineProps<{
    sites: CertifiedSite[];
    exportName: string;
}>();

const FORMAT_LABELS: Record<Format, string> = {
    welcomePage: "Welcome Page",
    topscroll: "Topscroll",
    midscroll: "Midscroll",
    doubleMidscroll: "Double Midscroll"
};

const gridApi = shallowRef();

const rowData = props.sites.map((site) => ({
    site: site.domain,
    siteUrl: `https://${site.domain}`,
    formats: site.formats.map((f) => FORMAT_LABELS[f]).join(", "),
    publisherName: site.publisher,
    country: site.country
}));

const colDefs = [
    {
        field: "site",
        headerName: "Site",
        filter: true,
        minWidth: 180,
        cellRenderer: (params) => {
            const hostName = new URL(params.data.siteUrl).hostname;
            return `<div class="grid grid-cols-[18px_1fr] items-center gap-3">
          <img src="https://icons.duckduckgo.com/ip3/${hostName}.ico" class="rounded-sm" alt="" />
          <a href="${params.data.siteUrl}?utm_source=gethighimpact.org" target="_blank" rel="noopener">${params.data.site}</a>
        </div>`;
        }
    },
    { field: "siteUrl", headerName: "Site URL", hide: true },
    { field: "formats", headerName: "Formats", filter: true, minWidth: 200 },
    { field: "publisherName", headerName: "Publisher", filter: true },
    { field: "country", headerName: "Country", filter: true, maxWidth: 130 }
];

const defaultColDef = { resizable: false };
const paginationPageSizeSelector = [10, 20, 40, 60, 80, 100];
const paginationPageSize = 20;

function resizeColumns() {
    if (!gridApi.value) return;
    if (window.innerWidth > 1280) {
        gridApi.value.sizeColumnsToFit();
    } else {
        gridApi.value.autoSizeAllColumns();
    }
}

const onGridReady = (params) => {
    gridApi.value = params.api;
    window.addEventListener("resize", resizeColumns);
    resizeColumns();
};

onBeforeUnmount(() => window.removeEventListener("resize", resizeColumns));

const onBtnExport = () => {
    gridApi.value?.exportDataAsCsv({ allColumns: true, fileName: `${props.exportName}.csv` });
};
</script>

<template>
    <div class="certified-grid ag-theme-custom">
        <ag-grid-vue
            :rowData="rowData"
            :columnDefs="colDefs"
            :defaultColDef="defaultColDef"
            :pagination="true"
            :paginationPageSizeSelector="paginationPageSizeSelector"
            :paginationPageSize="paginationPageSize"
            @grid-ready="onGridReady"
            style="height: 500px"
        ></ag-grid-vue>
    </div>
    <div class="export-container flex justify-start" style="margin: 10px 0">
        <button
            v-on:click="onBtnExport()"
            class="primary font-bold py-2 px-4 rounded inline-flex items-center text-xs"
        >
            <svg class="fill-current w-4 h-4 mr-2" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">
                <path d="M13 8V2H7v6H2l8 8 8-8h-5zM0 18h20v2H0v-2z" />
            </svg>
            <span>Download CSV export file</span>
        </button>
    </div>
</template>
