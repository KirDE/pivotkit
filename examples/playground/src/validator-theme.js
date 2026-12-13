// Light or dark for the view file check, before its first paint (validator.html loads this in its
// head, as a classic script, so in a function: no globals). Embedded in the documentation site (same
// origin): the site's switch, which sets data-md-color-scheme ("default" or "slate") on its body. On
// its own, or in a page of another origin: the system's. validator.css has the dark tokens under
// [data-theme="dark"] (#839).
(() => {
    let site = null;
    try {
        site = window.parent !== window ? window.parent.document.body : null;
    } catch {
        // a parent of another origin cannot be read
    }
    const system = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
        const scheme = site?.getAttribute("data-md-color-scheme");
        document.documentElement.dataset.theme = (scheme ? scheme === "slate" : system.matches) ? "dark" : "light";
    };
    apply();
    system.addEventListener("change", apply);
    if (site) {
        new MutationObserver(apply).observe(site, { attributes: true, attributeFilter: ["data-md-color-scheme"] });
    }
})();
