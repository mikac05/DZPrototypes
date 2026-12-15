const prefix = "ngss3.pm.route-v2.metrics.";
const session = () => {
    let id = sessionStorage.getItem(prefix);
    if (!id) {
        id = crypto.randomUUID();
        sessionStorage.setItem(prefix, id);
    }
    return id;
};
export function record(site, user, kind, m, at, origin) {
    try {
        const key = [prefix + site, user, session(), kind, m, Math.floor(at / 86400)].join(".");
        if (localStorage.getItem(key))
            return;
        localStorage.setItem(key, JSON.stringify({
            user,
            kind,
            m,
            at,
            origin,
            variant: user === "alpha" ? "control" : "event",
            device: innerWidth <= 800 ? "mobile" : "desktop",
        }));
    }
    catch {
        /* Demo metrics must never interrupt an order. */
    }
}
export function observed(site) {
    const rows = [];
    for (const key of Object.keys(localStorage))
        if (key.startsWith(prefix + site + ".")) {
            try {
                const v = JSON.parse(localStorage.getItem(key) ?? "null");
                if (v && ["alpha", "beta"].includes(v.user))
                    rows.push(v);
            }
            catch {
                /* ignore incomplete telemetry */
            }
        }
    return rows;
}
export function observeCards(container, site, user, at) {
    const timers = new Map();
    const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
            const el = entry.target;
            clearTimeout(timers.get(el));
            if (entry.intersectionRatio >= 0.5)
                timers.set(el, window.setTimeout(() => {
                    if (el.isConnected && !document.hidden)
                        record(site, user, "card_view", Number(el.dataset.m), at, "category");
                }, 1000));
        }
    }, { threshold: 0.5 });
    container.querySelectorAll(".route-card").forEach((card) => observer.observe(card));
    return () => {
        observer.disconnect();
        timers.forEach((n) => clearTimeout(n));
    };
}
