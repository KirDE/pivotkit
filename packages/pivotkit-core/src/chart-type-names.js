/*
 * The picker names each choice. A description names the type saved in the view: "stacked" and
 * "horizontal" are settings of a bar chart. Keep the forms separate so each loads where it is used.
 */

export const ENGLISH_CHART_CHOICES = {
    auto: "Automatic", bar: "Bars", stacked: "Stacked bars", horizontal: "Horizontal bars", line: "Lines",
    area: "Area", pie: "Pie", donut: "Donut", heatmap: "Heatmap", combo: "Bars and lines", treemap: "Treemap"
};

/** @satisfies {Omit<typeof ENGLISH_CHART_CHOICES, "stacked" | "horizontal">} */
export const ENGLISH_CHART_TYPES = {
    auto: "chart", bar: "bar chart", line: "line chart", area: "area chart", pie: "pie chart",
    donut: "donut chart", heatmap: "heatmap chart", combo: "combo chart", treemap: "treemap chart"
};

/** @satisfies {typeof ENGLISH_CHART_CHOICES} */
export const GERMAN_CHART_CHOICES = {
    auto: "Automatisch", bar: "Balken", stacked: "Gestapelte Balken", horizontal: "Liegende Balken", line: "Linien",
    area: "Fläche", pie: "Kreis", donut: "Ring", heatmap: "Heatmap", combo: "Balken und Linien", treemap: "Treemap"
};

/** @satisfies {typeof ENGLISH_CHART_TYPES} */
export const GERMAN_CHART_TYPES = {
    auto: "Diagramm", bar: "Balkendiagramm", line: "Liniendiagramm", area: "Flächendiagramm", pie: "Kreisdiagramm",
    donut: "Ringdiagramm", heatmap: "Heatmap", combo: "Balken- und Liniendiagramm", treemap: "Treemap"
};
