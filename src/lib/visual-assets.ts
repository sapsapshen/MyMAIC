// Visual-only image assets for UI enrichment (carousels, backgrounds, CTA).
// Pure presentational data; no business logic. All images are local campus
// shots served from /images/campus/.

export interface VisualImage {
  src: string;
  alt: string;
}

export const CAMPUS_CAROUSEL: VisualImage[] = [
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: 'University library reading room' },
  { src: '/images/campus/20161004_campus_3773.jpg', alt: 'University campus walkway' },
  {
    src: '/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp',
    alt: 'Gothic university campus',
  },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];

export const LIBRARY_CAROUSEL: VisualImage[] = [
  { src: '/images/campus/Mansueto Reading Room.jpg', alt: 'University library reading room' },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];

export const CAMPUS_CAROUSEL_2: VisualImage[] = [
  {
    src: '/images/campus/chicago-usa-april-scenic-view-university-campus-featuring-gothic-architecture-pathways-trees-line-grassy-area-385212043.webp',
    alt: 'Gothic university campus',
  },
  { src: '/images/campus/20161004_campus_3773.jpg', alt: 'University campus walkway' },
  { src: '/images/campus/images.jpg', alt: 'Campus academic atmosphere' },
];
