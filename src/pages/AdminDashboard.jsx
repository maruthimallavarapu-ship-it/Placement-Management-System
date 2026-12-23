import { useEffect, useState } from "react";
import {
  collection, getDocs, getDoc, addDoc, query, where, doc, updateDoc, onSnapshot,
} from "firebase/firestore";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";

const STATUS_COLORS = {
  applied: "#8884d8",
  shortlisted: "#ffc658",
  interview: "#ff8042",
  selected: "#4caf50",
  rejected: "#f44336",
};

// Opens a base64 PDF in a new browser tab. Browsers block opening "data:" links
// directly, so the PDF is turned into a temporary blob URL first.
const openPdf = (base64) => {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

const TABS = [
  { id: "stats", label: "Placement Stats" },
  { id: "students", label: "Registered Students" },
  { id: "create", label: "Create Drive" },
  { id: "drives", label: "All Drives" },
];

export default function AdminDashboard() {
  const { currentUser } = useAuth();
  const [activeTab, setActiveTab] = useState("stats");
  const [drives, setDrives] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [selectedDrive, setSelectedDrive] = useState(null);
  const [stats, setStats] = useState(null);
  const [branchChartData, setBranchChartData] = useState([]);
  const [statusChartData, setStatusChartData] = useState([]);
  const [driveSearchTerm, setDriveSearchTerm] = useState("");
  const [students, setStudents] = useState([]);
  const [studentSearchTerm, setStudentSearchTerm] = useState("");
  const [editingDriveId, setEditingDriveId] = useState(null);
  const emptyForm = {
    companyName: "", jobRole: "", description: "", package: "",
    eligibleBranches: "", minCgpa: 0, maxBacklogs: 0,
    driveDate: "", applicationDeadline: "", allBranches: false,
  };
  const [form, setForm] = useState(emptyForm);

  const loadDrives = async () => {
    const snap = await getDocs(collection(db, "drives"));
    setDrives(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  };

  const loadStats = async () => {
    const studentsSnap = await getDocs(query(collection(db, "users"), where("role", "==", "student")));
    const drivesSnap = await getDocs(collection(db, "drives"));
    const appsSnap = await getDocs(collection(db, "applications"));

    const totalStudents = studentsSnap.size;
    const totalDrives = drivesSnap.size;
    const totalApplications = appsSnap.size;

    const allApps = appsSnap.docs.map((d) => d.data());
    const selected = allApps.filter((a) => a.status === "selected");
    const placedStudentIds = new Set(selected.map((a) => a.studentId));
    const placementPercentage = totalStudents > 0
      ? ((placedStudentIds.size / totalStudents) * 100).toFixed(2)
      : 0;

    setStats({
      totalStudents, totalDrives, totalApplications,
      placedCount: placedStudentIds.size, placementPercentage,
    });

    // Branch-wise placed count: look up each selected applicant's branch
    const allStudents = studentsSnap.docs.reduce((map, d) => {
      map[d.id] = d.data();
      return map;
    }, {});
    const branchCounts = {};
    selected.forEach((app) => {
      const branch = allStudents[app.studentId]?.branch || "Unknown";
      branchCounts[branch] = (branchCounts[branch] || 0) + 1;
    });
    setBranchChartData(
      Object.entries(branchCounts).map(([branch, count]) => ({ branch, placed: count }))
    );

    // Application status breakdown across all applications
    const statusCounts = {};
    allApps.forEach((app) => {
      statusCounts[app.status] = (statusCounts[app.status] || 0) + 1;
    });
    setStatusChartData(
      Object.entries(statusCounts).map(([status, count]) => ({ name: status, value: count }))
    );
  };

  useEffect(() => {
    loadDrives();
    loadStats();

    // Live list of registered students — updates automatically as new
    // students register, no manual refresh needed.
    const studentsQuery = query(collection(db, "users"), where("role", "==", "student"));
    const unsubStudents = onSnapshot(studentsQuery, (snap) => {
      setStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsubStudents();
  }, []);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm({ ...form, [name]: type === "checkbox" ? checked : value });
  };

  const handleSubmitDrive = async (e) => {
    e.preventDefault();
    const { allBranches, ...rest } = form;
    const driveData = {
      ...rest,
      eligibleBranches: allBranches
        ? []
        : form.eligibleBranches.split(",").map((b) => b.trim()).filter(Boolean),
      allBranchesEligible: allBranches,
      minCgpa: Number(form.minCgpa),
      maxBacklogs: Number(form.maxBacklogs),
    };

    if (editingDriveId) {
      await updateDoc(doc(db, "drives", editingDriveId), driveData);
      setEditingDriveId(null);
    } else {
      await addDoc(collection(db, "drives"), {
        ...driveData,
        status: "upcoming",
        createdBy: currentUser.uid,
      });
    }

    setForm(emptyForm);
    loadDrives();
    loadStats();
    setActiveTab("drives");
  };

  // Populate the form with an existing drive's data so the admin can edit it.
  // Updates save directly to Firestore, so students see the changes the next
  // time their dashboard loads — no separate step needed.
  const startEdit = (drive) => {
    setEditingDriveId(drive.id);
    setForm({
      companyName: drive.companyName || "",
      jobRole: drive.jobRole || "",
      description: drive.description || "",
      package: drive.package || "",
      eligibleBranches: (drive.eligibleBranches || []).join(", "),
      minCgpa: drive.minCgpa ?? 0,
      maxBacklogs: drive.maxBacklogs ?? 0,
      driveDate: drive.driveDate || "",
      applicationDeadline: drive.applicationDeadline || "",
      allBranches: !!drive.allBranchesEligible,
    });
    setActiveTab("create");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditingDriveId(null);
    setForm(emptyForm);
    setActiveTab("drives");
  };

  const viewApplicants = async (drive) => {
    setSelectedDrive(drive);
    const q = query(collection(db, "applications"), where("driveId", "==", drive.id));
    const snap = await getDocs(q);
    const baseApplicants = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

    // Resumes live on each student's own profile doc, not the application
    // itself, so fetch each applicant's profile to pull their resume in.
    const withResumes = await Promise.all(
      baseApplicants.map(async (app) => {
        const userSnap = await getDoc(doc(db, "users", app.studentId));
        const userData = userSnap.exists() ? userSnap.data() : {};
        return {
          ...app,
          resumeFileName: userData.resumeFileName || null,
          resumeData: userData.resumeData || null,
        };
      })
    );
    setApplicants(withResumes);
  };

  const updateStatus = async (appId, status) => {
    await updateDoc(doc(db, "applications", appId), { status });
    viewApplicants(selectedDrive);
    loadStats();
  };

  const filteredDrives = drives.filter((drive) => {
    const term = driveSearchTerm.trim().toLowerCase();
    return (
      !term ||
      drive.companyName?.toLowerCase().includes(term) ||
      drive.jobRole?.toLowerCase().includes(term)
    );
  });

  const filteredStudents = students.filter((student) => {
    const term = studentSearchTerm.trim().toLowerCase();
    return (
      !term ||
      student.name?.toLowerCase().includes(term) ||
      student.rollNumber?.toLowerCase().includes(term) ||
      student.branch?.toLowerCase().includes(term) ||
      student.email?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="dashboard">
      {/* ---------- Tab bar ---------- */}
      <div className="tabs">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.id === "create" && editingDriveId
              ? "Edit Drive"
              : tab.id === "students"
              ? `Registered Students (${students.length})`
              : tab.label}
          </button>
        ))}
      </div>

      {/* ---------- TAB 1: Placement Stats ---------- */}
      {activeTab === "stats" && (
        <div>
          <h2>Placement Stats</h2>
          {stats && (
            <div className="stats-grid">
              <div>
                <span className="stat-label">Total Students</span>
                <span className="stat-value">{stats.totalStudents}</span>
              </div>
              <div>
                <span className="stat-label">Total Drives</span>
                <span className="stat-value">{stats.totalDrives}</span>
              </div>
              <div>
                <span className="stat-label">Total Applications</span>
                <span className="stat-value">{stats.totalApplications}</span>
              </div>
              <div>
                <span className="stat-label">Placed</span>
                <span className="stat-value">
                  {stats.placedCount}
                  <small> ({stats.placementPercentage}%)</small>
                </span>
              </div>
            </div>
          )}

          {(branchChartData.length > 0 || statusChartData.length > 0) && (
            <div className="charts-grid">
              {branchChartData.length > 0 && (
                <div className="chart-card">
                  <h3>Branch-wise Placements</h3>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={branchChartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="branch" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="placed" fill="#1e3a5f" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {statusChartData.length > 0 && (
                <div className="chart-card">
                  <h3>Application Status Breakdown</h3>
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie
                        data={statusChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label
                      >
                        {statusChartData.map((entry, index) => (
                          <Cell key={index} fill={STATUS_COLORS[entry.name] || "#888"} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------- TAB 2: Registered Students ---------- */}
      {activeTab === "students" && (
        <div>
          <h2>Registered Students ({students.length})</h2>
          <input
            type="text"
            placeholder="Search by name, roll number, branch, or email..."
            value={studentSearchTerm}
            onChange={(e) => setStudentSearchTerm(e.target.value)}
            className="search-input"
          />
          <table>
            <thead>
              <tr>
                <th>Name</th><th>Roll No</th><th>Branch</th>
                <th>CGPA</th><th>Backlogs</th><th>Phone</th><th>Email</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: "center" }}>No students match your search.</td></tr>
              ) : (
                filteredStudents.map((student) => (
                  <tr key={student.id}>
                    <td>{student.name}</td>
                    <td>{student.rollNumber}</td>
                    <td>{student.branch}</td>
                    <td>{student.cgpa}</td>
                    <td>{student.backlogs}</td>
                    <td>{student.phone}</td>
                    <td>{student.email}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------- TAB 3: Create / Edit Drive ---------- */}
      {activeTab === "create" && (
        <div>
          <h2>{editingDriveId ? "Edit Drive" : "Create a New Drive"}</h2>
          <form onSubmit={handleSubmitDrive} className="drive-form">
            <input name="companyName" placeholder="Company Name" value={form.companyName} onChange={handleChange} required />
            <input name="jobRole" placeholder="Job Role" value={form.jobRole} onChange={handleChange} required />
            <input name="package" placeholder="Package (e.g. 6 LPA)" value={form.package} onChange={handleChange} />
            <label className="checkbox-label">
              <input
                type="checkbox"
                name="allBranches"
                checked={form.allBranches}
                onChange={handleChange}
              />
              Eligible for all branches
            </label>
            <input
              name="eligibleBranches"
              placeholder="Eligible Branches (comma separated)"
              value={form.eligibleBranches}
              onChange={handleChange}
              disabled={form.allBranches}
            />
            <input name="minCgpa" type="number" step="0.1" placeholder="Min CGPA" value={form.minCgpa} onChange={handleChange} />
            <input name="maxBacklogs" type="number" placeholder="Max Backlogs" value={form.maxBacklogs} onChange={handleChange} />
            <label>Drive Date: <input name="driveDate" type="date" value={form.driveDate} onChange={handleChange} required /></label>
            <label>Deadline: <input name="applicationDeadline" type="date" value={form.applicationDeadline} onChange={handleChange} required /></label>
            <textarea name="description" placeholder="Job Description" value={form.description} onChange={handleChange} />
            <div className="form-actions">
              <button type="submit">{editingDriveId ? "Update Drive" : "Create Drive"}</button>
              {editingDriveId && (
                <button type="button" className="btn-outline" onClick={cancelEdit}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* ---------- TAB 4: All Drives (+ applicants) ---------- */}
      {activeTab === "drives" && (
        <div>
          <h2>All Drives</h2>
          <input
            type="text"
            placeholder="Search by company or role..."
            value={driveSearchTerm}
            onChange={(e) => setDriveSearchTerm(e.target.value)}
            className="search-input"
          />
          <table>
            <thead>
              <tr><th>Company</th><th>Role</th><th>Deadline</th><th>Action</th></tr>
            </thead>
            <tbody>
              {filteredDrives.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: "center" }}>No drives match your search.</td></tr>
              ) : (
                filteredDrives.map((drive) => (
                  <tr key={drive.id}>
                    <td>{drive.companyName}</td>
                    <td>{drive.jobRole}</td>
                    <td>{drive.applicationDeadline}</td>
                    <td>
                      <div className="action-group">
                        <button onClick={() => viewApplicants(drive)}>View Applicants</button>
                        <button className="btn-outline" onClick={() => startEdit(drive)}>Edit</button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {selectedDrive && (
            <>
              <h3>Applicants for {selectedDrive.companyName}</h3>
              <table>
                <thead>
                  <tr><th>Name</th><th>Resume</th><th>Status</th><th>Update</th></tr>
                </thead>
                <tbody>
                  {applicants.map((app) => (
                    <tr key={app.id}>
                      <td>{app.studentName}</td>
                      <td>
                        {app.resumeFileName ? (
                          <button type="button" className="btn-outline" onClick={() => openPdf(app.resumeData)}>
                            View
                          </button>
                        ) : (
                          "Not uploaded"
                        )}
                      </td>
                      <td><span className={`badge badge-${app.status}`}>{app.status}</span></td>
                      <td>
                        <select value={app.status} onChange={(e) => updateStatus(app.id, e.target.value)}>
                          <option value="applied">Applied</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="interview">Interview</option>
                          <option value="selected">Selected</option>
                          <option value="rejected">Rejected</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  );
}
