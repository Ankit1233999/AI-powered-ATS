import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import WorkIcon from "@mui/icons-material/Work";
import api, { apiError } from "../api";

export default function ExploreJobs({ user, onApply, onRequireAuth }) {
  const [filters, setFilters] = useState({ department: "", location: "" });
  const [applied, setApplied] = useState({ department: "", location: "" });

  const params = new URLSearchParams();
  if (applied.department.trim()) params.set("department", applied.department.trim());
  if (applied.location.trim()) params.set("location", applied.location.trim());
  const queryString = params.toString();

  const { data = [], isLoading, error } = useQuery({
    queryKey: ["public-jobs", queryString],
    queryFn: () =>
      api.get(`/jobs${queryString ? `?${queryString}` : ""}`).then((r) => r.data.jobs),
    retry: false,
  });

  const handleApplyClick = (jobId) => {
    if (!user) {
      onRequireAuth("register", jobId);
      return;
    }
    onApply(jobId);
  };

  return (
    <Box>
      <Card
        variant="outlined"
        sx={{
          mb: 3,
          background: "linear-gradient(135deg, #eef2ff 0%, #ffffff 100%)",
          borderColor: "#c7d2fe",
        }}
      >
        <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            justifyContent="space-between"
            alignItems={{ md: "center" }}
            spacing={2}
          >
            <Box>
              <Typography variant="h4" fontWeight={800} sx={{ mb: 0.5 }}>
                Open Positions
              </Typography>
              <Typography color="text.secondary">
                Browse active roles, review required skills, and apply with AI-powered resume matching.
              </Typography>
            </Box>
            {!user && (
              <Stack direction="row" spacing={1.5} flexShrink={0}>
                <Button variant="outlined" onClick={() => onRequireAuth("login")}>
                  Sign in
                </Button>
                <Button variant="contained" onClick={() => onRequireAuth("register")}>
                  Register
                </Button>
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Stack
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              setApplied(filters);
            }}
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            alignItems={{ sm: "center" }}
          >
            <TextField
              label="Department"
              size="small"
              value={filters.department}
              onChange={(e) => setFilters({ ...filters, department: e.target.value })}
              sx={{ minWidth: 200 }}
            />
            <TextField
              label="Location"
              size="small"
              value={filters.location}
              onChange={(e) => setFilters({ ...filters, location: e.target.value })}
              sx={{ minWidth: 200 }}
            />
            <Stack direction="row" spacing={1}>
              <Button type="submit" variant="contained">
                Filter
              </Button>
              <Button
                onClick={() => {
                  const empty = { department: "", location: "" };
                  setFilters(empty);
                  setApplied(empty);
                }}
              >
                Clear
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>

      {isLoading && <Typography>Loading open positions…</Typography>}
      {error && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {apiError(error)}
        </Alert>
      )}

      <Grid container spacing={2}>
        {data.map((job) => (
          <Grid size={{ xs: 12, md: 6, lg: 4 }} key={job._id}>
            <Card variant="outlined" sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
              <CardContent sx={{ flexGrow: 1, display: "flex", flexDirection: "column" }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                  <Chip label={job.employmentType} size="small" color="primary" variant="outlined" />
                  <Typography variant="caption" color="text.secondary">
                    {job.location}
                  </Typography>
                </Stack>

                <Typography variant="h6" fontWeight={800} sx={{ mt: 1.5 }}>
                  {job.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                  {job.department}
                </Typography>

                <Typography
                  variant="body2"
                  sx={{
                    mb: 2,
                    display: "-webkit-box",
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {job.description}
                </Typography>

                {job.requirements?.length > 0 && (
                  <Stack direction="row" flexWrap="wrap" spacing={0.75} useFlexGap sx={{ mb: 2 }}>
                    {job.requirements.slice(0, 6).map((req) => (
                      <Chip key={req} label={req} size="small" />
                    ))}
                  </Stack>
                )}

                <Box sx={{ mt: "auto", pt: 1 }}>
                  {user?.role === "recruiter" ? (
                    <Typography variant="caption" color="text.secondary">
                      Recruiter view — manage openings in Jobs
                    </Typography>
                  ) : (
                    <Button
                      fullWidth
                      variant="contained"
                      startIcon={<WorkIcon />}
                      onClick={() => handleApplyClick(job._id)}
                    >
                      {user ? "Apply now" : "Sign in / Register to Apply"}
                    </Button>
                  )}
                </Box>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {!isLoading && !error && !data.length && (
        <Typography color="text.secondary">
          No open positions match your search right now.
        </Typography>
      )}
    </Box>
  );
}
