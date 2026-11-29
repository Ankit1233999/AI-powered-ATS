import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  CssBaseline,
  Dialog,
  DialogContent,
  DialogTitle,
  Drawer,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Toolbar,
  Typography,
} from "@mui/material";
import WorkIcon from "@mui/icons-material/Work";
import api, { apiError } from "./api";
import ExploreJobs from "./pages/ExploreJobs";
import Jobs from "./pages/Jobs";
import Candidates from "./pages/Candidates";
import Applications from "./pages/Application";
import "./App.css";

const drawerWidth = 250;

function AuthDialog({ open, initialMode, onClose, onAuth }) {
  const [mode, setMode] = useState(initialMode || "login");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "applicant",
    recruiterInviteCode: "",
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const endpoint = mode === "login" ? "/auth/login" : "/auth/register";
      const payload =
        mode === "login" ? { email: form.email, password: form.password } : form;
      const { data } = await api.post(endpoint, payload);
      onAuth(data);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>
        <Typography variant="h5" fontWeight={800} component="span">
          {mode === "login" ? "Sign in to HireAI" : "Create your account"}
        </Typography>
      </DialogTitle>
      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        <Box component="form" onSubmit={submit} sx={{ pt: 1 }}>
          <Stack spacing={2}>
            {mode === "register" && (
              <>
                <TextField
                  required
                  label="Full name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
                <TextField
                  select
                  label="Account type"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <MenuItem value="applicant">Applicant</MenuItem>
                  <MenuItem value="recruiter">Recruiter</MenuItem>
                </TextField>
                {form.role === "recruiter" && (
                  <TextField
                    required
                    label="Recruiter invite code"
                    value={form.recruiterInviteCode}
                    onChange={(e) =>
                      setForm({ ...form, recruiterInviteCode: e.target.value })
                    }
                  />
                )}
              </>
            )}
            <TextField
              required
              type="email"
              label="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
            <TextField
              required
              type="password"
              label="Password"
              helperText={mode === "register" ? "At least 8 characters" : ""}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <Button type="submit" variant="contained" disabled={loading}>
              {loading
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}
            </Button>
            <Button
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
              }}
            >
              {mode === "login"
                ? "Need an account? Register"
                : "Already have an account? Sign in"}
            </Button>
          </Stack>
        </Box>
      </DialogContent>
    </Dialog>
  );
}

function Dashboard({ user }) {
  const recruiter = user.role === "recruiter";
  const { data = [] } = useQuery({
    queryKey: ["dashboard", user.role],
    queryFn: () =>
      api
        .get(recruiter ? "/applications/manage" : "/applications/mine")
        .then((r) => r.data.applications),
  });
  const pending = data.filter((a) => a.analysis?.status === "pending").length;
  const interviews = data.filter((a) => a.stage === "interview").length;
  const offered = data.filter((a) => a.stage === "offered").length;

  return (
    <Box>
      <Typography variant="h4" fontWeight={800}>
        Welcome, {user.name}
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 3 }}>
        {recruiter
          ? "Here is the latest hiring activity."
          : "Track your job applications in one place."}
      </Typography>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
        {[
          [recruiter ? "Applications" : "My applications", data.length],
          ["Interviews", interviews],
          ["Offers", offered],
          ["Analysis pending", pending],
        ].map(([label, value]) => (
          <Card key={label} sx={{ minWidth: 180 }}>
            <CardContent>
              <Typography color="text.secondary">{label}</Typography>
              <Typography variant="h4" fontWeight={800}>
                {value}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </Box>
  );
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ats_session"));
    } catch {
      return null;
    }
  });
  const [page, setPage] = useState(() => (session ? "Dashboard" : "Explore Jobs"));
  const [authModal, setAuthModal] = useState({ open: false, mode: "login" });
  const [pendingJobId, setPendingJobId] = useState("");

  const openAuth = (mode = "login", jobId = "") => {
    setPendingJobId(jobId);
    setAuthModal({ open: true, mode });
  };

  const login = ({ user, token }) => {
    localStorage.setItem("ats_token", token);
    localStorage.setItem("ats_session", JSON.stringify(user));
    setSession(user);
    setAuthModal({ open: false, mode: "login" });
    if (pendingJobId && user.role === "applicant") {
      setPage("Applications");
    } else {
      setPage("Dashboard");
    }
  };

  const logout = () => {
    localStorage.removeItem("ats_token");
    localStorage.removeItem("ats_session");
    setSession(null);
    setPendingJobId("");
    setPage("Explore Jobs");
  };

  useEffect(() => {
    if (!localStorage.getItem("ats_token")) return;
    api
      .get("/auth/me")
      .then((r) => {
        localStorage.setItem("ats_session", JSON.stringify(r.data.user));
        setSession(r.data.user);
      })
      .catch(() => {
        localStorage.removeItem("ats_token");
        localStorage.removeItem("ats_session");
        setSession(null);
        setPage("Explore Jobs");
      });
  }, []);

  const recruiter = session?.role === "recruiter";
  const menu = !session
    ? ["Explore Jobs"]
    : recruiter
      ? ["Dashboard", "Jobs", "Candidates", "Applications", "Explore Jobs"]
      : ["Dashboard", "Explore Jobs", "Applications"];

  const handleApplyFromExplore = (jobId) => {
    setPendingJobId(jobId);
    setPage("Applications");
  };

  return (
    <Box className="app-shell">
      <CssBaseline />
      <Drawer
        variant="permanent"
        sx={{
          width: drawerWidth,
          flexShrink: 0,
          "& .MuiDrawer-paper": {
            width: drawerWidth,
            boxSizing: "border-box",
            bgcolor: "#111827",
            color: "white",
          },
        }}
      >
        <Box className="brand">
          <WorkIcon />
          <Box>
            <Typography fontWeight={800}>HireAI</Typography>
            <Typography variant="caption" color="#9ca3af">
              Applicant Tracking System
            </Typography>
          </Box>
        </Box>
        <List>
          {menu.map((item) => (
            <ListItemButton
              key={item}
              selected={page === item}
              onClick={() => setPage(item)}
            >
              <ListItemText primary={item} />
            </ListItemButton>
          ))}
        </List>
        <Box sx={{ mt: "auto", p: 2 }}>
          {session ? (
            <>
              <Typography fontWeight={700}>{session.name}</Typography>
              <Typography variant="caption" color="#9ca3af" display="block">
                {session.role}
              </Typography>
              <Button size="small" color="inherit" onClick={logout} sx={{ mt: 1 }}>
                Sign out
              </Button>
            </>
          ) : (
            <Stack spacing={1}>
              <Button
                variant="contained"
                size="small"
                onClick={() => openAuth("login")}
              >
                Sign in
              </Button>
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                onClick={() => openAuth("register")}
              >
                Register
              </Button>
            </Stack>
          )}
        </Box>
      </Drawer>

      <Box component="main" className="main-area">
        <AppBar position="static" elevation={0} sx={{ bgcolor: "white", color: "#172033" }}>
          <Toolbar sx={{ justifyContent: "space-between" }}>
            <Typography fontWeight={700}>{page}</Typography>
            {!session && (
              <Stack direction="row" spacing={1}>
                <Button size="small" onClick={() => openAuth("login")}>
                  Sign in
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  onClick={() => openAuth("register")}
                >
                  Register
                </Button>
              </Stack>
            )}
          </Toolbar>
        </AppBar>

        <Box className="page-content">
          {page === "Explore Jobs" && (
            <ExploreJobs
              user={session}
              onApply={handleApplyFromExplore}
              onRequireAuth={openAuth}
            />
          )}
          {page === "Dashboard" && session && <Dashboard user={session} />}
          {page === "Jobs" && recruiter && <Jobs />}
          {page === "Candidates" && recruiter && <Candidates />}
          {page === "Applications" && session && (
            <Applications
              key={pendingJobId || "applications"}
              user={session}
              preselectedJobId={pendingJobId}
            />
          )}
        </Box>
      </Box>

      <AuthDialog
        key={`${authModal.open}-${authModal.mode}`}
        open={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal({ ...authModal, open: false })}
        onAuth={login}
      />
    </Box>
  );
}
