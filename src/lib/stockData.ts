// ATLAS stock library data.
// Local clips: ~/workspace/stock-library/*.mp4 (Mixkit Stock Video Free License,
// verified per clip page 2026-12-25, see stock-library/INDEX.md). Their `url` is the
// known Mixkit source page where recorded, otherwise the Mixkit free-stock browse page;
// `localFile` is the on-disk clip to import. Curated cards link to Pexels/Pixabay
// SEARCH pages (free licence) — no direct file URLs are fabricated; pick + download
// a clip there, then import it. Apply in StockPanel inserts at the playhead.

export type StockCategory = 'Chemistry' | 'Biology' | 'Physics' | 'Study' | 'Motivation' | 'Medical';

export interface StockItem {
  id: string;
  title: string;
  category: StockCategory;
  tags: string[];
  keywords: string[];
  licence: string;
  /** Source/search page (never a fabricated direct file URL). */
  url: string;
  thumbColor: string;
  source: string;
  /** Present for clips already on disk in ~/workspace/stock-library. */
  localFile?: string;
  r2Url?: string;
  thumb?: string;
}

export const STOCK_CATEGORIES: StockCategory[] = ['Chemistry', 'Biology', 'Physics', 'Study', 'Motivation', 'Medical'];

export const STOCK: StockItem[] = [
  {
    "id": "stud-01",
    "title": "Concentrated Boy Studying at Home",
    "category": "Study",
    "tags": [
      "study",
      "focus",
      "home",
      "boy"
    ],
    "keywords": [
      "at",
      "boy",
      "concentrated",
      "focus",
      "home",
      "study",
      "studying"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#d97706",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4761.mp4"
  },
  {
    "id": "stud-02",
    "title": "Student Reads Book at Home at Night",
    "category": "Study",
    "tags": [
      "study",
      "night",
      "reading",
      "book"
    ],
    "keywords": [
      "at",
      "book",
      "home",
      "night",
      "reading",
      "reads",
      "student",
      "study"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#7e22ce",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/50127.mp4"
  },
  {
    "id": "stud-03",
    "title": "Student Writing Notebook in Classroom",
    "category": "Study",
    "tags": [
      "classroom",
      "writing",
      "notebook",
      "exam"
    ],
    "keywords": [
      "classroom",
      "exam",
      "in",
      "notebook",
      "student",
      "study",
      "writing"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/student-in-a-classroom-writing-in-her-notebook-28326/",
    "thumbColor": "#334155",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/28326.mp4"
  },
  {
    "id": "stud-04",
    "title": "Student Copying Notebook in Armchair",
    "category": "Study",
    "tags": [
      "study",
      "notebook",
      "copying",
      "home"
    ],
    "keywords": [
      "armchair",
      "copying",
      "home",
      "in",
      "notebook",
      "student",
      "study"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#0d9488",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/28318.mp4"
  },
  {
    "id": "stud-05",
    "title": "Student Reviewing Notes (Revision)",
    "category": "Study",
    "tags": [
      "revision",
      "notes",
      "review",
      "exam"
    ],
    "keywords": [
      "(revision)",
      "exam",
      "notes",
      "review",
      "reviewing",
      "revision",
      "student",
      "study"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#d97706",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/28330.mp4"
  },
  {
    "id": "stud-06",
    "title": "Student Highlighting Textbook",
    "category": "Study",
    "tags": [
      "highlight",
      "textbook",
      "revision",
      "marking"
    ],
    "keywords": [
      "highlight",
      "highlighting",
      "marking",
      "revision",
      "student",
      "study",
      "textbook"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#7e22ce",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/50126.mp4"
  },
  {
    "id": "stud-07",
    "title": "Note Desk with Books and Calculator",
    "category": "Study",
    "tags": [
      "notes",
      "desk",
      "calculator",
      "mcq"
    ],
    "keywords": [
      "and",
      "books",
      "calculator",
      "desk",
      "mcq",
      "note",
      "notes",
      "study",
      "with"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#334155",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/50111.mp4"
  },
  {
    "id": "phys-01",
    "title": "Science Student Whiteboard Formulas",
    "category": "Physics",
    "tags": [
      "whiteboard",
      "formula",
      "science",
      "class"
    ],
    "keywords": [
      "class",
      "formula",
      "formulas",
      "physics",
      "science",
      "student",
      "whiteboard"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#374151",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4619.mp4"
  },
  {
    "id": "stud-08",
    "title": "Student Draws Chart in Notebook",
    "category": "Study",
    "tags": [
      "chart",
      "graph",
      "notebook",
      "drawing"
    ],
    "keywords": [
      "chart",
      "drawing",
      "draws",
      "graph",
      "in",
      "notebook",
      "student",
      "study"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#0d9488",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/50110.mp4"
  },
  {
    "id": "stud-09",
    "title": "Young Man Studying Corridor Sheets",
    "category": "Study",
    "tags": [
      "study",
      "corridor",
      "sheets",
      "revision"
    ],
    "keywords": [
      "corridor",
      "man",
      "revision",
      "sheets",
      "study",
      "studying",
      "young"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#d97706",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/28317.mp4"
  },
  {
    "id": "stud-10",
    "title": "Students Resting in University Garden",
    "category": "Study",
    "tags": [
      "campus",
      "students",
      "garden",
      "break"
    ],
    "keywords": [
      "break",
      "campus",
      "garden",
      "in",
      "resting",
      "students",
      "study",
      "university"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#7e22ce",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4520.mp4"
  },
  {
    "id": "stud-11",
    "title": "Students Studying on Campus Bench",
    "category": "Study",
    "tags": [
      "campus",
      "bench",
      "study",
      "students"
    ],
    "keywords": [
      "bench",
      "campus",
      "on",
      "students",
      "study",
      "studying"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#334155",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4566.mp4"
  },
  {
    "id": "stud-12",
    "title": "Night Study Page Turn",
    "category": "Study",
    "tags": [
      "night",
      "study",
      "page",
      "book"
    ],
    "keywords": [
      "book",
      "night",
      "page",
      "study",
      "turn"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/a-young-student-turns-the-page-of-a-book-and-50128/",
    "thumbColor": "#0d9488",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/50128.mp4"
  },
  {
    "id": "stud-13",
    "title": "Pen Chart Notebook Night Lamp",
    "category": "Study",
    "tags": [
      "pen",
      "chart",
      "lamp",
      "night"
    ],
    "keywords": [
      "chart",
      "lamp",
      "night",
      "notebook",
      "pen",
      "study"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/a-young-student-with-a-black-pen-draws-a-mathematical-50113/",
    "thumbColor": "#d97706",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/50113.mp4"
  },
  {
    "id": "stud-14",
    "title": "Students Walking in University",
    "category": "Study",
    "tags": [
      "campus",
      "walk",
      "university",
      "students"
    ],
    "keywords": [
      "campus",
      "in",
      "students",
      "study",
      "university",
      "walk",
      "walking"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/students-walking-in-a-university-4519/",
    "thumbColor": "#7e22ce",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4519.mp4"
  },
  {
    "id": "stud-15",
    "title": "Students Walking Through College Garden",
    "category": "Study",
    "tags": [
      "college",
      "garden",
      "walk",
      "campus"
    ],
    "keywords": [
      "campus",
      "college",
      "garden",
      "students",
      "study",
      "through",
      "walk",
      "walking"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/students-walking-through-a-college-4560/",
    "thumbColor": "#334155",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4560.mp4"
  },
  {
    "id": "stud-16",
    "title": "Students Walking on University Campus",
    "category": "Study",
    "tags": [
      "campus",
      "walk",
      "university",
      "students"
    ],
    "keywords": [
      "campus",
      "on",
      "students",
      "study",
      "university",
      "walk",
      "walking"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/students-walking-on-a-university-campus-4503/",
    "thumbColor": "#0d9488",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4503.mp4"
  },
  {
    "id": "medi-01",
    "title": "Doctor Walking Hospital Hallway",
    "category": "Medical",
    "tags": [
      "doctor",
      "hospital",
      "hallway",
      "white coat"
    ],
    "keywords": [
      "doctor",
      "hallway",
      "hospital",
      "medical",
      "walking",
      "white coat"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/doctor-walking-down-a-hospital-hallway-4779/",
    "thumbColor": "#0891b2",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4779.mp4"
  },
  {
    "id": "medi-02",
    "title": "Doctor Mask and Gloves Hospital Hallway",
    "category": "Medical",
    "tags": [
      "doctor",
      "mask",
      "gloves",
      "hospital"
    ],
    "keywords": [
      "and",
      "doctor",
      "gloves",
      "hallway",
      "hospital",
      "mask",
      "medical"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#0e7490",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4745.mp4"
  },
  {
    "id": "medi-03",
    "title": "Young Doctor with Stethoscope",
    "category": "Medical",
    "tags": [
      "doctor",
      "stethoscope",
      "white coat",
      "checkup"
    ],
    "keywords": [
      "checkup",
      "doctor",
      "medical",
      "stethoscope",
      "white coat",
      "with",
      "young"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/young-doctor-listening-through-his-stethoscope-4795/",
    "thumbColor": "#155e75",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4795.mp4"
  },
  {
    "id": "moti-01",
    "title": "Woman Running in Park, Determination",
    "category": "Motivation",
    "tags": [
      "running",
      "determination",
      "park",
      "sun"
    ],
    "keywords": [
      "determination",
      "in",
      "motivation",
      "park",
      "park,",
      "running",
      "sun",
      "woman"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#f97316",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/52124.mp4"
  },
  {
    "id": "moti-02",
    "title": "Man Running on Track (Behind)",
    "category": "Motivation",
    "tags": [
      "running",
      "track",
      "discipline",
      "training"
    ],
    "keywords": [
      "(behind)",
      "discipline",
      "man",
      "motivation",
      "on",
      "running",
      "track",
      "training"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#15803d",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/32804.mp4"
  },
  {
    "id": "moti-03",
    "title": "Student Girl Smiling with Books",
    "category": "Motivation",
    "tags": [
      "success",
      "smile",
      "books",
      "result"
    ],
    "keywords": [
      "books",
      "girl",
      "motivation",
      "result",
      "smile",
      "smiling",
      "student",
      "success",
      "with"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#0369a1",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/28307.mp4"
  },
  {
    "id": "moti-04",
    "title": "Woman Running Track (Vertical)",
    "category": "Motivation",
    "tags": [
      "running",
      "vertical",
      "track",
      "focus"
    ],
    "keywords": [
      "(vertical)",
      "focus",
      "motivation",
      "running",
      "track",
      "vertical",
      "woman"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#a21caf",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/32807.mp4"
  },
  {
    "id": "moti-05",
    "title": "Frustrated Student, Notes on Floor",
    "category": "Motivation",
    "tags": [
      "failure",
      "frustrated",
      "stress",
      "notes"
    ],
    "keywords": [
      "failure",
      "floor",
      "frustrated",
      "motivation",
      "notes",
      "on",
      "stress",
      "student,"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/frustrated-student-at-his-school-studying-his-notes-28321/",
    "thumbColor": "#f97316",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/28321.mp4"
  },
  {
    "id": "moti-06",
    "title": "Student Doubtful at Whiteboard Equations",
    "category": "Motivation",
    "tags": [
      "doubt",
      "whiteboard",
      "equations",
      "struggle"
    ],
    "keywords": [
      "at",
      "doubt",
      "doubtful",
      "equations",
      "motivation",
      "struggle",
      "student",
      "whiteboard"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#15803d",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/29981.mp4"
  },
  {
    "id": "moti-07",
    "title": "Woman Scrolling Cell Phone in Bed",
    "category": "Motivation",
    "tags": [
      "phone",
      "distraction",
      "scrolling",
      "addiction"
    ],
    "keywords": [
      "addiction",
      "bed",
      "cell",
      "distraction",
      "in",
      "motivation",
      "phone",
      "scrolling",
      "woman"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#0369a1",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4911.mp4"
  },
  {
    "id": "moti-08",
    "title": "Young Man Scrolling Phone at Table",
    "category": "Motivation",
    "tags": [
      "phone",
      "distraction",
      "scrolling",
      "time waste"
    ],
    "keywords": [
      "at",
      "distraction",
      "man",
      "motivation",
      "phone",
      "scrolling",
      "table",
      "time waste",
      "young"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#a21caf",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4801.mp4"
  },
  {
    "id": "moti-09",
    "title": "Worried Man Head Down",
    "category": "Motivation",
    "tags": [
      "worried",
      "sad",
      "failure",
      "stress"
    ],
    "keywords": [
      "down",
      "failure",
      "head",
      "man",
      "motivation",
      "sad",
      "stress",
      "worried"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/worried-and-sad-man-with-his-head-down-4701/",
    "thumbColor": "#f97316",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4701.mp4"
  },
  {
    "id": "moti-10",
    "title": "Rain on Window",
    "category": "Motivation",
    "tags": [
      "rain",
      "window",
      "sad",
      "mood"
    ],
    "keywords": [
      "mood",
      "motivation",
      "on",
      "rain",
      "sad",
      "window"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/window-on-a-rainy-day-2846/",
    "thumbColor": "#15803d",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/2846.mp4"
  },
  {
    "id": "moti-11",
    "title": "Mosque at Night",
    "category": "Motivation",
    "tags": [
      "mosque",
      "night",
      "dua",
      "peace"
    ],
    "keywords": [
      "at",
      "dua",
      "mosque",
      "motivation",
      "night",
      "peace"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/mosque-during-the-night-4312/",
    "thumbColor": "#0369a1",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4312.mp4"
  },
  {
    "id": "moti-12",
    "title": "Silhouette at Sunrise",
    "category": "Motivation",
    "tags": [
      "sunrise",
      "silhouette",
      "hope",
      "morning"
    ],
    "keywords": [
      "at",
      "hope",
      "morning",
      "motivation",
      "silhouette",
      "sunrise"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/the-silhouette-of-a-woman-at-sunrise-4397/",
    "thumbColor": "#a21caf",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/4397.mp4"
  },
  {
    "id": "moti-13",
    "title": "Sunrise on the Ocean",
    "category": "Motivation",
    "tags": [
      "sunrise",
      "ocean",
      "hope",
      "new start"
    ],
    "keywords": [
      "hope",
      "motivation",
      "new start",
      "ocean",
      "on",
      "sunrise",
      "the"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/sunrise-on-the-ocean-1086/",
    "thumbColor": "#f97316",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/1086.mp4"
  },
  {
    "id": "moti-14",
    "title": "Exhausted Person on Couch",
    "category": "Motivation",
    "tags": [
      "exhausted",
      "tired",
      "burnout",
      "rest"
    ],
    "keywords": [
      "burnout",
      "couch",
      "exhausted",
      "motivation",
      "on",
      "person",
      "rest",
      "tired"
    ],
    "licence": "Mixkit Free License",
    "url": "https://mixkit.co/free-stock-video/",
    "thumbColor": "#15803d",
    "source": "local (stock-library)",
    "localFile": "~/workspace/stock-library/25579.mp4"
  },
  {
    "id": "chem-01",
    "title": "Lab Flask Bubbling Reaction",
    "category": "Chemistry",
    "tags": [
      "flask",
      "reaction",
      "lab",
      "liquid"
    ],
    "keywords": [
      "bubbling",
      "chemistry",
      "flask",
      "lab",
      "liquid",
      "reaction"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/chemistry%20flask/",
    "thumbColor": "#0f766e",
    "source": "Pexels search"
  },
  {
    "id": "chem-02",
    "title": "Molecule Structure Animation",
    "category": "Chemistry",
    "tags": [
      "molecule",
      "atom",
      "bond",
      "organic"
    ],
    "keywords": [
      "animation",
      "atom",
      "bond",
      "chemistry",
      "molecule",
      "organic",
      "structure"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/molecule%20animation/",
    "thumbColor": "#2563eb",
    "source": "Pixabay search"
  },
  {
    "id": "chem-03",
    "title": "Beaker Colour Change Titration",
    "category": "Chemistry",
    "tags": [
      "beaker",
      "titration",
      "indicator",
      "colour"
    ],
    "keywords": [
      "beaker",
      "change",
      "chemistry",
      "colour",
      "indicator",
      "titration"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/chemistry%20beaker/",
    "thumbColor": "#ea580c",
    "source": "Pexels search"
  },
  {
    "id": "chem-04",
    "title": "Periodic Table Classroom",
    "category": "Chemistry",
    "tags": [
      "periodic",
      "element",
      "table"
    ],
    "keywords": [
      "chemistry",
      "classroom",
      "element",
      "periodic",
      "table"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/periodic%20table/",
    "thumbColor": "#6d28d9",
    "source": "Pixabay search"
  },
  {
    "id": "chem-05",
    "title": "Test Tubes in Laboratory",
    "category": "Chemistry",
    "tags": [
      "test tube",
      "lab",
      "samples"
    ],
    "keywords": [
      "chemistry",
      "in",
      "lab",
      "laboratory",
      "samples",
      "test",
      "test tube",
      "tubes"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/test%20tubes%20laboratory/",
    "thumbColor": "#0f766e",
    "source": "Pexels search"
  },
  {
    "id": "chem-06",
    "title": "Scientist Pipetting Sample",
    "category": "Chemistry",
    "tags": [
      "pipette",
      "scientist",
      "sample",
      "lab"
    ],
    "keywords": [
      "chemistry",
      "lab",
      "pipette",
      "pipetting",
      "sample",
      "scientist"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/scientist%20pipette/",
    "thumbColor": "#2563eb",
    "source": "Pixabay search"
  },
  {
    "id": "chem-07",
    "title": "Chemical Reaction Smoke",
    "category": "Chemistry",
    "tags": [
      "reaction",
      "smoke",
      "experiment"
    ],
    "keywords": [
      "chemical",
      "chemistry",
      "experiment",
      "reaction",
      "smoke"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/chemical%20reaction/",
    "thumbColor": "#ea580c",
    "source": "Pexels search"
  },
  {
    "id": "chem-08",
    "title": "Bunsen Burner Flame",
    "category": "Chemistry",
    "tags": [
      "burner",
      "flame",
      "heating",
      "lab"
    ],
    "keywords": [
      "bunsen",
      "burner",
      "chemistry",
      "flame",
      "heating",
      "lab"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/bunsen%20burner/",
    "thumbColor": "#6d28d9",
    "source": "Pixabay search"
  },
  {
    "id": "chem-09",
    "title": "Crystals Growing Close-Up",
    "category": "Chemistry",
    "tags": [
      "crystal",
      "solid",
      "structure"
    ],
    "keywords": [
      "chemistry",
      "close-up",
      "crystal",
      "crystals",
      "growing",
      "solid",
      "structure"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/crystals%20macro/",
    "thumbColor": "#0f766e",
    "source": "Pexels search"
  },
  {
    "id": "chem-10",
    "title": "Acid Base pH Test",
    "category": "Chemistry",
    "tags": [
      "ph",
      "acid",
      "base",
      "indicator"
    ],
    "keywords": [
      "acid",
      "base",
      "chemistry",
      "indicator",
      "ph",
      "test"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/ph%20test/",
    "thumbColor": "#2563eb",
    "source": "Pixabay search"
  },
  {
    "id": "chem-11",
    "title": "Distillation Apparatus",
    "category": "Chemistry",
    "tags": [
      "distillation",
      "separation",
      "apparatus"
    ],
    "keywords": [
      "apparatus",
      "chemistry",
      "distillation",
      "separation"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/distillation%20laboratory/",
    "thumbColor": "#ea580c",
    "source": "Pexels search"
  },
  {
    "id": "chem-12",
    "title": "Gloved Hands Mixing Chemicals",
    "category": "Chemistry",
    "tags": [
      "gloves",
      "mixing",
      "safety",
      "lab"
    ],
    "keywords": [
      "chemicals",
      "chemistry",
      "gloved",
      "gloves",
      "hands",
      "lab",
      "mixing",
      "safety"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/mixing%20chemicals%20gloves/",
    "thumbColor": "#6d28d9",
    "source": "Pixabay search"
  },
  {
    "id": "biol-01",
    "title": "DNA Helix Animation",
    "category": "Biology",
    "tags": [
      "dna",
      "gene",
      "helix",
      "genetics"
    ],
    "keywords": [
      "animation",
      "biology",
      "dna",
      "gene",
      "genetics",
      "helix"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/dna%20helix/",
    "thumbColor": "#db2777",
    "source": "Pexels search"
  },
  {
    "id": "biol-02",
    "title": "Cell Under Microscope",
    "category": "Biology",
    "tags": [
      "cell",
      "microscope",
      "nucleus"
    ],
    "keywords": [
      "biology",
      "cell",
      "microscope",
      "nucleus",
      "under"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/cell%20microscope/",
    "thumbColor": "#16a34a",
    "source": "Pixabay search"
  },
  {
    "id": "biol-03",
    "title": "Human Heart Beating",
    "category": "Biology",
    "tags": [
      "heart",
      "pulse",
      "circulation"
    ],
    "keywords": [
      "beating",
      "biology",
      "circulation",
      "heart",
      "human",
      "pulse"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/human%20heart%20beating/",
    "thumbColor": "#dc2626",
    "source": "Pexels search"
  },
  {
    "id": "biol-04",
    "title": "Leaf Photosynthesis Sunlight",
    "category": "Biology",
    "tags": [
      "leaf",
      "photosynthesis",
      "plant"
    ],
    "keywords": [
      "biology",
      "leaf",
      "photosynthesis",
      "plant",
      "sunlight"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/leaf%20sunlight/",
    "thumbColor": "#65a30d",
    "source": "Pixabay search"
  },
  {
    "id": "biol-05",
    "title": "Brain Neurons Network",
    "category": "Biology",
    "tags": [
      "brain",
      "neuron",
      "nervous",
      "synapse"
    ],
    "keywords": [
      "biology",
      "brain",
      "nervous",
      "network",
      "neuron",
      "neurons",
      "synapse"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/brain%20neurons/",
    "thumbColor": "#db2777",
    "source": "Pexels search"
  },
  {
    "id": "biol-06",
    "title": "Blood Cells Flow",
    "category": "Biology",
    "tags": [
      "blood",
      "rbc",
      "vessel",
      "circulation"
    ],
    "keywords": [
      "biology",
      "blood",
      "cells",
      "circulation",
      "flow",
      "rbc",
      "vessel"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/blood%20cells/",
    "thumbColor": "#16a34a",
    "source": "Pixabay search"
  },
  {
    "id": "biol-07",
    "title": "Bacteria Microscope View",
    "category": "Biology",
    "tags": [
      "bacteria",
      "microbe",
      "microscope"
    ],
    "keywords": [
      "bacteria",
      "biology",
      "microbe",
      "microscope",
      "view"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/bacteria%20microscope/",
    "thumbColor": "#dc2626",
    "source": "Pexels search"
  },
  {
    "id": "biol-08",
    "title": "Human Skeleton Anatomy",
    "category": "Biology",
    "tags": [
      "skeleton",
      "bone",
      "anatomy"
    ],
    "keywords": [
      "anatomy",
      "biology",
      "bone",
      "human",
      "skeleton"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/human%20skeleton/",
    "thumbColor": "#65a30d",
    "source": "Pixabay search"
  },
  {
    "id": "biol-09",
    "title": "Plant Growing Timelapse",
    "category": "Biology",
    "tags": [
      "plant",
      "growth",
      "seed",
      "timelapse"
    ],
    "keywords": [
      "biology",
      "growing",
      "growth",
      "plant",
      "seed",
      "timelapse"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/plant%20growing%20timelapse/",
    "thumbColor": "#db2777",
    "source": "Pexels search"
  },
  {
    "id": "biol-10",
    "title": "Butterfly Life Cycle Nature",
    "category": "Biology",
    "tags": [
      "butterfly",
      "insect",
      "metamorphosis"
    ],
    "keywords": [
      "biology",
      "butterfly",
      "cycle",
      "insect",
      "life",
      "metamorphosis",
      "nature"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/butterfly/",
    "thumbColor": "#16a34a",
    "source": "Pixabay search"
  },
  {
    "id": "biol-11",
    "title": "Lungs Breathing Animation",
    "category": "Biology",
    "tags": [
      "lungs",
      "respiration",
      "breathing"
    ],
    "keywords": [
      "animation",
      "biology",
      "breathing",
      "lungs",
      "respiration"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/lungs%20breathing/",
    "thumbColor": "#dc2626",
    "source": "Pexels search"
  },
  {
    "id": "biol-12",
    "title": "Eye Close-Up Iris",
    "category": "Biology",
    "tags": [
      "eye",
      "iris",
      "vision",
      "sense"
    ],
    "keywords": [
      "biology",
      "close-up",
      "eye",
      "iris",
      "sense",
      "vision"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/human%20eye%20close%20up/",
    "thumbColor": "#65a30d",
    "source": "Pixabay search"
  },
  {
    "id": "phys-02",
    "title": "Pendulum Motion",
    "category": "Physics",
    "tags": [
      "pendulum",
      "oscillation",
      "gravity",
      "motion"
    ],
    "keywords": [
      "gravity",
      "motion",
      "oscillation",
      "pendulum",
      "physics"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/pendulum/",
    "thumbColor": "#eab308",
    "source": "Pexels search"
  },
  {
    "id": "phys-03",
    "title": "Electric Circuit and Bulb",
    "category": "Physics",
    "tags": [
      "circuit",
      "current",
      "voltage",
      "bulb"
    ],
    "keywords": [
      "and",
      "bulb",
      "circuit",
      "current",
      "electric",
      "physics",
      "voltage"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/electric%20circuit/",
    "thumbColor": "#0284c7",
    "source": "Pixabay search"
  },
  {
    "id": "phys-04",
    "title": "Prism Light Spectrum",
    "category": "Physics",
    "tags": [
      "prism",
      "optics",
      "spectrum",
      "refraction"
    ],
    "keywords": [
      "light",
      "optics",
      "physics",
      "prism",
      "refraction",
      "spectrum"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/prism%20light/",
    "thumbColor": "#1e40af",
    "source": "Pexels search"
  },
  {
    "id": "phys-05",
    "title": "Planet Orbit Space",
    "category": "Physics",
    "tags": [
      "orbit",
      "gravity",
      "space",
      "planet"
    ],
    "keywords": [
      "gravity",
      "orbit",
      "physics",
      "planet",
      "space"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/planet%20orbit/",
    "thumbColor": "#374151",
    "source": "Pixabay search"
  },
  {
    "id": "phys-06",
    "title": "Newton Cradle Balls",
    "category": "Physics",
    "tags": [
      "momentum",
      "collision",
      "newton"
    ],
    "keywords": [
      "balls",
      "collision",
      "cradle",
      "momentum",
      "newton",
      "physics"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/newton%20cradle/",
    "thumbColor": "#eab308",
    "source": "Pexels search"
  },
  {
    "id": "phys-07",
    "title": "Magnet and Iron Filings",
    "category": "Physics",
    "tags": [
      "magnet",
      "magnetic field",
      "iron"
    ],
    "keywords": [
      "and",
      "filings",
      "iron",
      "magnet",
      "magnetic field",
      "physics"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/magnet%20iron%20filings/",
    "thumbColor": "#0284c7",
    "source": "Pixabay search"
  },
  {
    "id": "phys-08",
    "title": "Water Waves Ripple",
    "category": "Physics",
    "tags": [
      "wave",
      "ripple",
      "frequency"
    ],
    "keywords": [
      "frequency",
      "physics",
      "ripple",
      "water",
      "wave",
      "waves"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/water%20waves%20ripple/",
    "thumbColor": "#1e40af",
    "source": "Pexels search"
  },
  {
    "id": "phys-09",
    "title": "Falling Object Slow Motion",
    "category": "Physics",
    "tags": [
      "gravity",
      "free fall",
      "motion"
    ],
    "keywords": [
      "falling",
      "free fall",
      "gravity",
      "motion",
      "object",
      "physics",
      "slow"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/falling%20slow%20motion/",
    "thumbColor": "#374151",
    "source": "Pixabay search"
  },
  {
    "id": "phys-10",
    "title": "Solar Panel Sunlight",
    "category": "Physics",
    "tags": [
      "solar",
      "energy",
      "panel",
      "sun"
    ],
    "keywords": [
      "energy",
      "panel",
      "physics",
      "solar",
      "sun",
      "sunlight"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/solar%20panel/",
    "thumbColor": "#eab308",
    "source": "Pexels search"
  },
  {
    "id": "phys-11",
    "title": "Lightning Storm Sky",
    "category": "Physics",
    "tags": [
      "lightning",
      "electric",
      "storm",
      "charge"
    ],
    "keywords": [
      "charge",
      "electric",
      "lightning",
      "physics",
      "sky",
      "storm"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/lightning%20storm/",
    "thumbColor": "#0284c7",
    "source": "Pixabay search"
  },
  {
    "id": "phys-12",
    "title": "Telescope Stars Night Sky",
    "category": "Physics",
    "tags": [
      "telescope",
      "stars",
      "astronomy",
      "night"
    ],
    "keywords": [
      "astronomy",
      "night",
      "physics",
      "sky",
      "stars",
      "telescope"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/telescope%20stars/",
    "thumbColor": "#1e40af",
    "source": "Pexels search"
  },
  {
    "id": "phys-13",
    "title": "Sound Wave Speaker Vibration",
    "category": "Physics",
    "tags": [
      "sound",
      "wave",
      "vibration",
      "speaker"
    ],
    "keywords": [
      "physics",
      "sound",
      "speaker",
      "vibration",
      "wave"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/speaker%20vibration/",
    "thumbColor": "#374151",
    "source": "Pixabay search"
  },
  {
    "id": "medi-04",
    "title": "Hospital Emergency Room",
    "category": "Medical",
    "tags": [
      "hospital",
      "emergency",
      "ward"
    ],
    "keywords": [
      "emergency",
      "hospital",
      "medical",
      "room",
      "ward"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/hospital%20emergency/",
    "thumbColor": "#0284c7",
    "source": "Pexels search"
  },
  {
    "id": "medi-05",
    "title": "Surgeon Operating Theatre",
    "category": "Medical",
    "tags": [
      "surgeon",
      "operation",
      "theatre",
      "surgery"
    ],
    "keywords": [
      "medical",
      "operating",
      "operation",
      "surgeon",
      "surgery",
      "theatre"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/surgeon%20operating%20room/",
    "thumbColor": "#0891b2",
    "source": "Pixabay search"
  },
  {
    "id": "medi-06",
    "title": "Nurse Checking Patient",
    "category": "Medical",
    "tags": [
      "nurse",
      "patient",
      "care",
      "ward"
    ],
    "keywords": [
      "care",
      "checking",
      "medical",
      "nurse",
      "patient",
      "ward"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/nurse%20patient%20hospital/",
    "thumbColor": "#0e7490",
    "source": "Pexels search"
  },
  {
    "id": "medi-07",
    "title": "Medical Student Anatomy Study",
    "category": "Medical",
    "tags": [
      "medical student",
      "anatomy",
      "study"
    ],
    "keywords": [
      "anatomy",
      "medical",
      "medical student",
      "student",
      "study"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/medical%20student%20anatomy/",
    "thumbColor": "#155e75",
    "source": "Pixabay search"
  },
  {
    "id": "medi-08",
    "title": "Stethoscope Heart Check",
    "category": "Medical",
    "tags": [
      "stethoscope",
      "heart",
      "checkup"
    ],
    "keywords": [
      "check",
      "checkup",
      "heart",
      "medical",
      "stethoscope"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/stethoscope%20doctor/",
    "thumbColor": "#0284c7",
    "source": "Pexels search"
  },
  {
    "id": "medi-09",
    "title": "Ambulance Emergency Lights",
    "category": "Medical",
    "tags": [
      "ambulance",
      "emergency",
      "rescue"
    ],
    "keywords": [
      "ambulance",
      "emergency",
      "lights",
      "medical",
      "rescue"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/ambulance/",
    "thumbColor": "#0891b2",
    "source": "Pixabay search"
  },
  {
    "id": "medi-10",
    "title": "X-Ray Scan Viewing",
    "category": "Medical",
    "tags": [
      "xray",
      "scan",
      "diagnosis",
      "radiology"
    ],
    "keywords": [
      "diagnosis",
      "medical",
      "radiology",
      "scan",
      "viewing",
      "x-ray",
      "xray"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/x%20ray%20doctor/",
    "thumbColor": "#0e7490",
    "source": "Pexels search"
  },
  {
    "id": "medi-11",
    "title": "Blood Pressure Check",
    "category": "Medical",
    "tags": [
      "blood pressure",
      "bp",
      "checkup"
    ],
    "keywords": [
      "blood",
      "blood pressure",
      "bp",
      "check",
      "checkup",
      "medical",
      "pressure"
    ],
    "licence": "Pixabay Content License (free)",
    "url": "https://pixabay.com/videos/search/blood%20pressure%20check/",
    "thumbColor": "#155e75",
    "source": "Pixabay search"
  },
  {
    "id": "medi-12",
    "title": "Graduating Medical Students",
    "category": "Medical",
    "tags": [
      "graduation",
      "doctor",
      "success",
      "mbbs"
    ],
    "keywords": [
      "doctor",
      "graduating",
      "graduation",
      "mbbs",
      "medical",
      "students",
      "success"
    ],
    "licence": "Pexels License (free)",
    "url": "https://www.pexels.com/search/videos/medical%20graduation/",
    "thumbColor": "#0284c7",
    "source": "Pexels search"
  }
];

/** Ranked search over title/category/tags/keywords. Empty topic returns all. */
export function searchStock(topic: string): StockItem[] {
  const words = topic.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...STOCK];
  const scored = STOCK.map((item) => {
    const title = item.title.toLowerCase();
    const hay = [title, item.category.toLowerCase(), ...item.tags, ...item.keywords].join(' ');
    let score = 0;
    for (const w of words) {
      if (title.includes(w)) score += 3;
      if (item.tags.some((t) => t.includes(w))) score += 2;
      else if (hay.includes(w)) score += 1;
    }
    return { item, score };
  }).filter((s) => s.score > 0);
  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return scored.map((s) => s.item);
}

const R2='https://pub-b4694b65380f466b92b1406ed375dc7b.r2.dev';
for(const item of STOCK){ if(item.localFile){ const f=item.localFile.split('/').pop(); item.r2Url=`${R2}/clips/${f}`; item.thumb=`${R2}/thumbs/${f?.replace('.mp4','.jpg')}`; item.source='R2 ready'; } }
