import { Router } from "express";
import crypto from "node:crypto";
import Application, { PIPELINE_STAGES } from "../models/Application.js";
import Job from "../models/Job.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { resumeUpload } from "../middleware/upload.js";
import { getResumeDownloadUrl, storeResume, verifyLocalResumeToken } from "../config/storage.js";
import { extractResumeText } from "../services/resumeParser.js";
import { analyzeCandidate } from "../services/candidateAnalysis.js";
import { sendStageNotification } from "../services/notificationService.js";

const router = Router();
const extension = (name) => name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";
const upload = (req, res) => new Promise((resolve, reject) => resumeUpload(req, res, (error) => error ? reject(error) : resolve()));

router.post("/", requireAuth, requireRole("applicant"), async (req, res, next) => {
  try {
    await upload(req, res);
    const { jobId, coverLetter = "" } = req.body;
    if (!jobId || !req.file) return res.status(400).json({ message: "A job and resume are required." });
    const job = await Job.findOne({ _id: jobId, status: "open", archivedAt: null });
    if (!job) return res.status(404).json({ message: "This job is not available for applications." });
    if (await Application.exists({ job: job.id, applicant: req.user.id })) return res.status(409).json({ message: "You have already applied for this job." });
    const key = `resumes/${job.id}/${req.user.id}/${crypto.randomUUID()}${extension(req.file.originalname)}`;
    await storeResume({ key, body: req.file.buffer, contentType: req.file.mimetype });
    let resumeText = "";
    let analysis = { status: "pending" };
    try {
      resumeText = await extractResumeText(req.file);
      const result = await analyzeCandidate({ job, resumeText });
      analysis = { status: "completed", ...result, analyzedAt: new Date(), error: result.analysisWarning || "" };
    } catch (analysisError) {
      analysis = { status: "failed", error: analysisError.message };
    }
    const application = await Application.create({
      job: job.id, applicant: req.user.id, coverLetter,
      resume: { key, originalName: req.file.originalname, contentType: req.file.mimetype, size: req.file.size },
      resumeText, analysis,
      statusHistory: [{ stage: "applied", changedBy: req.user.id }],
    });
    res.status(201).json({ application });
  } catch (error) { next(error); }
});

router.get("/mine", requireAuth, requireRole("applicant"), async (req, res, next) => {
  try { res.json({ applications: await Application.find({ applicant: req.user.id }).populate("job", "title department location employmentType").sort({ createdAt: -1 }) }); } catch (error) { next(error); }
});

router.get("/manage", requireAuth, requireRole("recruiter"), async (req, res, next) => {
  try {
    const jobs = await Job.find({ createdBy: req.user.id }).select("_id");
    const jobIds = jobs.map((job) => job.id);
    const query = { job: { $in: jobIds } };
    if (req.query.jobId) {
      if (!jobIds.includes(String(req.query.jobId))) return res.json({ applications: [], stages: PIPELINE_STAGES });
      query.job = req.query.jobId;
    }
    if (req.query.stage && PIPELINE_STAGES.includes(req.query.stage)) query.stage = req.query.stage;
    const minScore = Number(req.query.minScore);
    if (Number.isFinite(minScore) && minScore >= 0 && minScore <= 100) query["analysis.matchScore"] = { $gte: minScore };
    const minExperience = Number(req.query.minExperience);
    if (Number.isFinite(minExperience) && minExperience >= 0 && minExperience <= 80) query["analysis.yearsExperience"] = { $gte: minExperience };
    const skills = String(req.query.skills || "").split(",").map((skill) => skill.trim()).filter(Boolean).slice(0, 10);
    if (skills.length) query["analysis.matchedSkills"] = { $all: skills.map((skill) => new RegExp(`^${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")) };
    const sort = req.query.sort === "newest" ? { createdAt: -1 } : { "analysis.matchScore": -1, createdAt: -1 };
    const applications = await Application.find(query).populate("applicant", "name email").populate("job", "title department").sort(sort);
    res.json({ applications, stages: PIPELINE_STAGES });
  } catch (error) { next(error); }
});

router.patch("/:id/stage", requireAuth, requireRole("recruiter"), async (req, res, next) => {
  try {
    const { stage } = req.body;
    if (!PIPELINE_STAGES.includes(stage)) return res.status(400).json({ message: "Invalid pipeline stage." });
    const application = await Application.findById(req.params.id).populate("job", "createdBy title").populate("applicant", "name email");
    if (!application || application.job.createdBy.toString() !== req.user.id) return res.status(404).json({ message: "Application not found." });
    let notification = { sent: false, reason: "Stage was unchanged." };
    if (application.stage !== stage) {
      application.stage = stage; application.statusHistory.push({ stage, changedBy: req.user.id }); await application.save();
      try { notification = await sendStageNotification({ applicant: application.applicant, job: application.job, stage }); }
      catch (notificationError) { console.error("Application notification failed:", notificationError.message); notification = { sent: false, reason: "The stage was updated, but the email could not be sent." }; }
    }
    res.json({ application, notification });
  } catch (error) { next(error); }
});

router.post("/:id/analyze", requireAuth, requireRole("recruiter"), async (req, res, next) => {
  try {
    const application = await Application.findById(req.params.id).select("+resumeText").populate("job");
    if (!application || application.job.createdBy.toString() !== req.user.id) return res.status(404).json({ message: "Application not found." });
    if (!application.resumeText) return res.status(422).json({ message: "This resume has no readable text to analyze." });
    const result = await analyzeCandidate({ job: application.job, resumeText: application.resumeText });
    application.analysis = { status: "completed", ...result, analyzedAt: new Date(), error: result.analysisWarning || "" };
    await application.save();
    res.json({ analysis: application.analysis });
  } catch (error) { next(error); }
});

router.get("/download", async (req, res) => {
  try {
    const filePath = verifyLocalResumeToken(String(req.query.token || ""));
    res.download(filePath);
  } catch {
    res.status(401).json({ message: "Invalid or expired download link." });
  }
});

router.get("/:id/resume", requireAuth, async (req, res, next) => {
  try {
    const application = await Application.findById(req.params.id).populate("job", "createdBy");
    if (!application) return res.status(404).json({ message: "Application not found." });
    const isOwner = application.applicant.toString() === req.user.id;
    const isRecruiter = req.user.role === "recruiter" && application.job?.createdBy?.toString() === req.user.id;
    if (!isOwner && !isRecruiter) return res.status(403).json({ message: "You do not have permission for this resume." });
    const baseUrl = `${req.protocol}://${req.get("host")}`;
    res.json({ url: await getResumeDownloadUrl(application.resume.key, baseUrl), expiresInSeconds: 300 });
  } catch (error) { next(error); }
});
export default router;
