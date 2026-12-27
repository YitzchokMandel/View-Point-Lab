/** Photos people can put on a board. The files are in public/covers, credits included. */
export const COVERS = [
  { id: "hot-air-balloons", name: "Hot air balloons" },
  { id: "palm-beach", name: "Palm beach" },
  { id: "waves", name: "Ocean waves" },
  { id: "lake", name: "Mountain lake" },
  { id: "sunset", name: "Mountain sunset" },
  { id: "fruit", name: "Fruit" },
  { id: "citrus", name: "Pink citrus" },
  { id: "library", name: "Library" },
  { id: "stationery", name: "Pens and notebook" },
  { id: "color-balls", name: "Colorful balls" },
  { id: "balloons", name: "Party balloons" },
  { id: "court", name: "Sports court" },
];

export const coverPath = (id: string) => `/covers/${id}.webp`;
