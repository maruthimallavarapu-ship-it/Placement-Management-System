import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const [form, setForm] = useState({
    name: "", email: "", password: "", role: "student",
    rollNumber: "", branch: "", cgpa: "", backlogs: "", phone: "",
  });
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "phone") {
      const digitsOnly = value.replace(/\D/g, "").slice(0, 10);
      setForm({ ...form, phone: digitsOnly });
      return;
    }
    setForm({ ...form, [name]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (form.role === "student" && form.phone && form.phone.length !== 10) {
      setError("Phone number must be exactly 10 digits.");
      return;
    }

    if (
      form.role === "student" &&
      (!form.rollNumber.trim() || !form.branch.trim() || !form.cgpa || form.backlogs === "" || !form.phone)
    ) {
      setError("Please fill in all student details before registering.");
      return;
    }

    try {
      const { email, password, ...profileData } = form;
      // Store numeric fields properly
      const cleanProfile = {
        ...profileData,
        cgpa: profileData.cgpa ? Number(profileData.cgpa) : 0,
        backlogs: Number(profileData.backlogs || 0),
      };
      await register(email, password, cleanProfile);
      navigate(form.role === "admin" ? "/admin" : "/student");
    } catch (err) {
      setError(err.message.replace("Firebase: ", ""));
    }
  };

  return (
    <div className="auth-container">
      <h2>Register</h2>
      <form onSubmit={handleSubmit}>
        <input name="name" placeholder="Full Name" onChange={handleChange} required />
        <input name="email" type="email" placeholder="Email" onChange={handleChange} required />
        <div className="password-field">
          <input name="password" type={showPassword ? "text" : "password"} placeholder="Password (min 6 chars)" onChange={handleChange} required minLength={6} />
          <button
            type="button"
            className="password-toggle"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a18.7 18.7 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
        {/* Registration is student-only. Admin accounts are created by the owner in the Firebase console. */}

        {form.role === "student" && (
          <>
            <input name="rollNumber" placeholder="Roll Number" value={form.rollNumber} onChange={handleChange} required />
            <input name="branch" placeholder="Branch (e.g. CSE)" value={form.branch} onChange={handleChange} required />
            <input name="cgpa" type="number" step="0.01" placeholder="CGPA" value={form.cgpa} onChange={handleChange} required />
            <input name="backlogs" type="number" placeholder="Backlogs" value={form.backlogs} onChange={handleChange} required />
            <input
              name="phone"
              placeholder="Phone (10 digits)"
              value={form.phone}
              onChange={handleChange}
              inputMode="numeric"
              required
            />
          </>
        )}

        {error && <p className="error">{error}</p>}
        <button type="submit">Register</button>
      </form>
      <p>Already have an account? <Link to="/login">Login</Link></p>
    </div>
  );
}
