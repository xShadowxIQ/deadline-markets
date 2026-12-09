// Verifies the composed demo video: samples every second and flags any frame
// that is effectively blank (near-uniform pixels), so a broken shot can never
// reach the release unnoticed.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const video = process.argv[2] || path.join(ROOT, "artifacts/deadline-demo-v4.mp4");
const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", video], { encoding: "utf8" }).trim());

const samples = [];
for (let t = 0; t < duration; t += 1) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", video, "-frames:v", "1", "-vf", "scale=64:36,format=gray", "-f", "rawvideo", "-pix_fmt", "gray", "-"], { encoding: "buffer", maxBuffer: 8 * 1024 * 1024 });
  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const value = raw[i];
    sum += value;
    sumSq += value * value;
    count += 1;
  }
  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  const stddev = Math.sqrt(Math.max(variance, 0));
  samples.push({ t, mean: Number(mean.toFixed(1)), stddev: Number(stddev.toFixed(1)) });
}

const blank = samples.filter((sample) => sample.stddev < 6);
const flat = samples.filter((sample) => sample.stddev < 12);
const report = {
  generatedAt: new Date().toISOString(),
  video: path.relative(ROOT, video),
  durationSeconds: duration,
  method: "One frame sampled per second, downscaled to 64x36 greyscale; stddev measures pixel variation. A blank or single-colour shot scores near zero.",
  minStddev: Math.min(...samples.map((sample) => sample.stddev)),
  meanStddev: Number((samples.reduce((total, sample) => total + sample.stddev, 0) / samples.length).toFixed(1)),
  blankSeconds: blank.map((sample) => sample.t),
  lowVariationSeconds: flat.map((sample) => sample.t),
  samples,
};
fs.writeFileSync(path.join(ROOT, "artifacts/deadline-demo-v4-qc.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ durationSeconds: duration, minStddev: report.minStddev, meanStddev: report.meanStddev, blankSeconds: report.blankSeconds, lowVariationSeconds: report.lowVariationSeconds }, null, 2));
if (blank.length) throw new Error(`Video has blank seconds: ${blank.map((sample) => sample.t).join(", ")}`);
