// Mock sample data and storage for Zero-Key Hackathon Demo Mode
import { Complaint, User } from "@/types";

export const DEMO_USER: User = {
  uid: "demo_user_vizag",
  name: "Demo Citizen",
  email: "demo@janvoice.gov.in",
  role: "citizen",
  ward: "2",
  createdAt: new Date(),
};

export const DEMO_MP_USER: User = {
  uid: "demo_mp_vizag",
  name: "MP — Visakhapatnam East",
  email: "mp@vizag.gov.in",
  role: "mp",
  department: "GVMC",
  ward: "2",
  createdAt: new Date(),
};

export const INITIAL_DEMO_COMPLAINTS: Complaint[] = [
  {
    id: "demo-complaint-1",
    title: "Large pothole on main road causing accidents",
    description: "Deep dangerous pothole near Zilla Parishad high school gate. Two wheelers are skidding and traffic is heavily backed up during school hours.",
    category: "roads",
    severity: "high",
    priorityScore: 88,
    status: "reported",
    location: {
      lat: 17.7285,
      lng: 83.3150,
      address: "Main Road, Near School, Madhurawada",
      ward: "2"
    },
    imageURLs: ["/before-pothole.jpg"],
    voiceURL: null,
    createdBy: "demo_user_vizag",
    createdAt: new Date(Date.now() - 3600000 * 3), // 3 hours ago
    updatedAt: new Date(Date.now() - 3600000 * 3),
  },
  {
    id: "demo-complaint-2",
    title: "Overflowing garbage bin spreading onto street",
    description: "Sanitation bins haven't been cleared for 4 days in Kondapeta market area. Stray cattle scattering waste and foul smell spreading across the residential colony.",
    category: "sanitation",
    severity: "medium",
    priorityScore: 65,
    status: "under_review",
    location: {
      lat: 17.6980,
      lng: 83.2200,
      address: "Commercial Center, Kondapeta",
      ward: "1"
    },
    imageURLs: ["/before-garbage.jpg"],
    voiceURL: null,
    createdBy: "demo_citizen_2",
    createdAt: new Date(Date.now() - 86400000 * 2), // 2 days ago
    updatedAt: new Date(Date.now() - 86400000 * 1),
  },
  {
    id: "demo-complaint-3",
    title: "Broken streetlights leaving lane in total darkness",
    description: "All streetlights along Lane 4 in Marikavalasa have been dark for over a week. Residents and women feel unsafe walking after 7 PM.",
    category: "electricity",
    severity: "high",
    priorityScore: 78,
    status: "reported",
    location: {
      lat: 17.8100,
      lng: 83.3550,
      address: "Lane 4, Marikavalasa",
      ward: "3"
    },
    imageURLs: [],
    voiceURL: null,
    createdBy: "demo_citizen_3",
    createdAt: new Date(Date.now() - 86400000 * 4),
    updatedAt: new Date(Date.now() - 86400000 * 4),
  },
  {
    id: "demo-complaint-4",
    title: "Drinking water pipeline leak wasting municipal supply",
    description: "Major drinking water pipeline cracked near Beach Road junction. Potable water continuously gushing onto the road since yesterday morning.",
    category: "water",
    severity: "critical",
    priorityScore: 92,
    status: "assigned",
    location: {
      lat: 17.7120,
      lng: 83.3240,
      address: "Beach Road Junction, Pandurangapuram",
      ward: "18"
    },
    imageURLs: [],
    voiceURL: null,
    createdBy: "demo_citizen_4",
    createdAt: new Date(Date.now() - 3600000 * 8),
    updatedAt: new Date(Date.now() - 3600000 * 2),
  },
  {
    id: "demo-complaint-5",
    title: "Cleared storm drain overflow after desilting",
    description: "Desilted the clogged drainage canal before monsoon rains near Gajuwaka junction. Flow restored and road flooding prevented.",
    category: "sanitation",
    severity: "low",
    priorityScore: 35,
    status: "resolved",
    location: {
      lat: 17.6890,
      lng: 83.2120,
      address: "Canal Road, Gajuwaka",
      ward: "65"
    },
    imageURLs: ["/after-garbage.jpg"],
    voiceURL: null,
    createdBy: "demo_citizen_5",
    createdAt: new Date(Date.now() - 86400000 * 6),
    updatedAt: new Date(Date.now() - 86400000 * 1),
  }
];

// Helper to determine if we are in demo mode (no Firebase keys configured or explicit DEMO flag)
export const isDemoMode = (): boolean => {
  if (process.env.NEXT_PUBLIC_DEMO_MODE === "true") return true;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!apiKey || apiKey === "your_firebase_api_key" || apiKey.includes("your_")) return true;
  return false;
};

const STORAGE_KEY = "janvoice_demo_complaints_v1";

export const getDemoComplaints = (): Complaint[] => {
  if (typeof window === "undefined") {
    return INITIAL_DEMO_COMPLAINTS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_DEMO_COMPLAINTS));
      return INITIAL_DEMO_COMPLAINTS;
    }
    const parsed = JSON.parse(raw) as Array<Omit<Complaint, "createdAt" | "updatedAt"> & { createdAt: string | Date; updatedAt: string | Date }>;
    return parsed.map((c) => ({
      ...c,
      createdAt: new Date(c.createdAt),
      updatedAt: new Date(c.updatedAt)
    }));
  } catch {
    return INITIAL_DEMO_COMPLAINTS;
  }
};

export const saveDemoComplaint = (complaint: Complaint): Complaint => {
  const current = getDemoComplaints();
  const created: Complaint = {
    ...complaint,
    id: complaint.id || `demo-${Date.now()}`,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  const updated = [created, ...current];
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("janvoice-demo-storage"));
    } catch (e) {
      console.warn("Could not save to localStorage", e);
    }
  }
  return created;
};

export const updateDemoComplaintStatus = (id: string, status: Complaint["status"]): void => {
  const current = getDemoComplaints();
  const updated = current.map(c => c.id === id ? { ...c, status, updatedAt: new Date() } : c);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("janvoice-demo-storage"));
    } catch (e) {
      console.warn("Could not update demo complaint status", e);
    }
  }
};
