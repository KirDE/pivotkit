// the page's own texts in the report's two languages (the report has its own); the data sets' names
// and the start questions stay English (lang="en"): they are the data's, and the questions' slugs are
// in the address
export const TEXTS = {
    en: {
        data: "Data",
        rows: "Rows",
        start: "Start",
        language: "Language",
        theme: "Theme",
        real: "Real data",
        generated: "Generated data",
        empty: "Empty report",
        themes: { auto: "Auto", light: "Light", dark: "Dark" },
        file: "Your file {file}, read in this browser: nothing is uploaded. Data → Back to original data shows the playground's again.",
        source: "Data:",
        asOf: ", as of {date}",
        pick: "Pick a question under Start, then change it.",
        generatedIntro: "Generated data with a fixed seed. Drag fields, click values, export.",
        help: "The report’s help (How do I…?, or only ? where its toolbar is short of room) shows each step."
    },
    de: {
        data: "Daten",
        rows: "Zeilen",
        start: "Start",
        language: "Sprache",
        theme: "Design",
        real: "Echte Daten",
        generated: "Erzeugte Daten",
        empty: "Leerer Bericht",
        themes: { auto: "Auto", light: "Hell", dark: "Dunkel" },
        file: "Die Datei {file}, in diesem Browser gelesen: nichts wird hochgeladen. Daten → Zurück zu den Originaldaten zeigt wieder die des Playgrounds.",
        source: "Daten:",
        asOf: ", Stand {date}",
        pick: "Unter Start eine Frage wählen, dann ändern.",
        generatedIntro: "Erzeugte Daten, fester Startwert. Felder ziehen, Werte anklicken, exportieren.",
        help: "Die Hilfe des Berichts (Wie geht …?, bei wenig Platz nur ?) zeigt jeden Schritt."
    }
};
