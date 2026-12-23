import { useEffect, useState } from "react";
import {
  collection, addDoc, query, where, serverTimestamp, onSnapshot, doc, updateDoc,
} from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";

const TABS = [
  { id: "drives", label: "Available Drives" },
  { id: "applications", label: "My Applications" },
  { id: "resume", label: "My Resume" },
];

export default function StudentDashboard() {
  const { currentUser, profile } = useAuth();
  const [activeTab, setActiveTab] = useState("drives");
  const [dragging, setDragging] = useState(false);
  const [drives, setDrives] = useState([]);
  const [myApplications, setMyApplications] = useState([]);
  const [message, setMessage] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [resumeInfo, setResumeInfo] = useState({ fileName: null, data: null });
  const [uploadStatus, setUploadStatus] = useState("");

  const MAX_RESUME_BYTES = 500 * 1024; // 500 KB — keeps the whole profile doc safely under Firestore's 1 MB limit

  // Live listeners instead of a one-time fetch: whenever the admin adds,
  // edits, or deletes a drive — or this student's application status
  // changes — this screen updates automatically, with no refresh needed.
  useEffect(() => {
    const unsubDrives = onSnapshot(collection(db, "drives"), (snap) => {
      setDrives(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    const appsQuery = query(collection(db, "applications"), where("studentId", "==", currentUser.uid));
    const unsubApps = onSnapshot(appsQuery, (snap) => {
      setMyApplications(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    });

    return () => {
      unsubDrives();
      unsubApps();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watches the student's own profile doc for resume info specifically,
  // so the "My Resume" section updates immediately after an upload.
  useEffect(() => {
    const unsubProfile = onSnapshot(doc(db, "users", currentUser.uid), (snap) => {
      if (snap.exists()) {
        setResumeInfo({
          fileName: snap.data().resumeFileName || null,
          data: snap.data().resumeData || null,
        });
      }
    });
    return () => unsubProfile();
  }, [currentUser.uid]);

  // Branch match ignores case (e.g. "cse" matches "CSE") and trims spaces,
  // so admins and students don't have to type branches with identical casing.
  // A drive marked allBranchesEligible skips the branch check entirely.
  const isEligible = (drive) => {
    const studentBranch = (profile?.branch || "").trim().toLowerCase();
    const branchMatch =
      drive.allBranchesEligible ||
      drive.eligibleBranches?.some((b) => b.trim().toLowerCase() === studentBranch);
    return (
      branchMatch &&
      Number(profile?.cgpa) >= Number(drive.minCgpa) &&
      Number(profile?.backlogs) <= Number(drive.maxBacklogs)
    );
  };

  const appliedDriveIds = myApplications.map((a) => a.driveId);

  const filteredDrives = drives.filter((drive) => {
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      drive.companyName?.toLowerCase().includes(term) ||
      drive.jobRole?.toLowerCase().includes(term);
    const matchesEligible = !eligibleOnly || isEligible(drive);
    return matchesSearch && matchesEligible;
  });

  const handleApply = async (drive) => {
    setMessage("");
    if (!isEligible(drive)) {
      setMessage("You are not eligible for this drive");
      return;
    }
    try {
      await addDoc(collection(db, "applications"), {
        studentId: currentUser.uid,
        studentName: profile?.name,
        driveId: drive.id,
        companyName: drive.companyName,
        jobRole: drive.jobRole,
        status: "applied",
        appliedAt: serverTimestamp(),
      });
      setMessage("Applied successfully!");
    } catch (err) {
      setMessage("Failed to apply: " + err.message);
    }
  };

  // Opens the saved resume in a new browser tab so the student can check it.
  // (Browsers block opening "data:" links directly, so the PDF is converted to
  // a temporary blob URL first.)
  const openResume = () => {
    try {
      const bytes = Uint8Array.from(atob(resumeInfo.data), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setUploadStatus("Could not open the resume. Try uploading it again.");
    }
  };

  const handleResumeUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadStatus("");

    if (file.type !== "application/pdf") {
      setUploadStatus("Please select a PDF file.");
      return;
    }
    if (file.size > MAX_RESUME_BYTES) {
      setUploadStatus("File too large — resume must be under 500 KB.");
      return;
    }

    setUploadStatus("Uploading...");
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64Data = reader.result.split(",")[1]; // strip the "data:application/pdf;base64," prefix
        await updateDoc(doc(db, "users", currentUser.uid), {
          resumeData: base64Data,
          resumeFileName: file.name,
        });
        setUploadStatus("Resume uploaded successfully!");
      } catch (err) {
        setUploadStatus("Upload failed: " + err.message);
      }
    };
    reader.onerror = () => setUploadStatus("Failed to read the file.");
    reader.readAsDataURL(file);
  };

  return (
    <div className="dashboard">
      {/* ---------- Tab bar ---------- */}
      <div className="tabs">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => {
              setActiveTab(tab.id);
              setMessage("");
            }}
          >
            {tab.id === "applications"
              ? `My Applications (${myApplications.length})`
              : tab.label}
          </button>
        ))}
      </div>

      {/* ---------- TAB 1: Available Drives ---------- */}
      {activeTab === "drives" && (
        <div>
          <h2>Available Drives</h2>
          {message && <p className="info">{message}</p>}

          <div className="filter-bar">
            <input
              type="text"
              placeholder="Search by company or role..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={eligibleOnly}
                onChange={(e) => setEligibleOnly(e.target.checked)}
              />
              Show only drives I'm eligible for
            </label>
          </div>

          <table>
            <thead>
              <tr>
                <th>Company</th><th>Role</th><th>Package</th>
                <th>Deadline</th><th>Eligible</th><th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredDrives.length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: "center" }}>No drives match your search.</td></tr>
              ) : (
                filteredDrives.map((drive) => (
                  <tr key={drive.id}>
                    <td>{drive.companyName}</td>
                    <td>{drive.jobRole}</td>
                    <td>{drive.package}</td>
                    <td>{drive.applicationDeadline}</td>
                    <td>{isEligible(drive) ? "Yes" : "No"}</td>
                    <td>
                      {appliedDriveIds.includes(drive.id) ? (
                        <span className="badge badge-applied">Applied</span>
                      ) : (
                        <button disabled={!isEligible(drive)} onClick={() => handleApply(drive)}>
                          Apply
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------- TAB 2: My Applications ---------- */}
      {activeTab === "applications" && (
        <div>
          <h2>My Applications</h2>
          <table>
            <thead>
              <tr><th>Company</th><th>Role</th><th>Status</th></tr>
            </thead>
            <tbody>
              {myApplications.length === 0 ? (
                <tr><td colSpan={3} style={{ textAlign: "center" }}>You haven't applied to any drives yet.</td></tr>
              ) : (
                myApplications.map((app) => (
                  <tr key={app.id}>
                    <td>{app.companyName}</td>
                    <td>{app.jobRole}</td>
                    <td><span className={`badge badge-${app.status}`}>{app.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------- TAB 3: My Resume ---------- */}
      {activeTab === "resume" && (
        <div>
          <h2>My Resume</h2>
          <div className="resume-card">
            {resumeInfo.fileName ? (
              <div className="resume-current">
                <div className="file-icon">PDF</div>
                <div className="file-meta">
                  <strong>{resumeInfo.fileName}</strong>
                  <span>Your current resume</span>
                </div>
                <button type="button" onClick={openResume}>
                  View Resume
                </button>
              </div>
            ) : (
              <p className="resume-empty">No resume uploaded yet.</p>
            )}

            <label
              className={`dropzone ${dragging ? "drag" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleResumeUpload({ target: { files: e.dataTransfer.files } });
              }}
            >
              <input type="file" accept="application/pdf" onChange={handleResumeUpload} hidden />
              <svg className="dz-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span className="dz-title">
                {resumeInfo.fileName ? "Replace your resume" : "Upload your resume"}
              </span>
              <span className="dz-sub">Click to browse, or drag and drop your PDF here</span>
              <span className="dz-hint">PDF only · max 500 KB</span>
            </label>

            {uploadStatus && (
              <p className={`status-msg ${/success|uploading/i.test(uploadStatus) ? "ok" : "bad"}`}>
                {uploadStatus}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
