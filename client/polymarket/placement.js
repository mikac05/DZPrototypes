export const featuredKey = "ngss3.pm.home.featured.v1";
export function readFeatured() {
    try {
        return localStorage.getItem(featuredKey);
    }
    catch {
        return null;
    }
}
