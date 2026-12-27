export function getDefaultGalleryColumns(): number {
    const width = window.innerWidth;
    if (width >= 1024) return 3;
    if (width >= 600) return 2;
    return 1;
}
