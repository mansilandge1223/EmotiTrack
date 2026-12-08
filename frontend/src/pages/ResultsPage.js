import React, { useState, useEffect } from "react";
import axios from "axios";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from "recharts";

const API = "http://localhost:8000";

const STEP_ICONS = ["🎬", "🔊", "👤", "💬", "🎭", "🧠", "✅"];
const STEP_NAMES = [
  "Splitting video",
  "Audio extraction",
  "Face extraction",
  "Text extraction",
  "Emotion detection",
  "Screening model",
  "Complete",
];

const EMOTION_COLORS = {
  happy: "#22c55e",
  sad: "#3b82f6",
  angry: "#ef4444",
  fearful: "#f59e0b",
  disgusted: "#8b5cf6",
  surprised: "#ec4899",
  neutral: "#94a3b8",
};

const FEATURE_DESCRIPTIONS = {
  audio_pause_count: "Number of silent pauses",
  audio_pause_mean_duration: "Average pause length (seconds)",
  audio_pause_to_speech_ratio: "Silence / speech time",
  audio_speech_duration: "Total speaking time (seconds)",
  audio_total_duration: "Recording length (seconds)",
  audio_pause_max_duration: "Longest pause (seconds)",
  audio_pause_ratio: "Share of recording that is silence",
  audio_speech_rate: "Words per second of speech",
  audio_speech_rate_wpm: "Words per minute",
  audio_f0_mean: "Average voice pitch (Hz)",
  audio_f0_std: "Pitch variability (Hz)",
  audio_f0_range: "Pitch range (Hz)",
  audio_pitch_mean: "Average voice pitch (semitones)",
  audio_pitch_std: "Pitch variability (semitones)",
  audio_pitch_range: "Pitch range (semitones)",
  audio_loudness_mean: "Average perceived loudness",
  audio_loudness_std: "Loudness variability",
  audio_spectral_flux_mean: "Spectral flux (how fast the voice spectrum changes)",
  audio_alpha_ratio_mean: "Alpha ratio (low vs high frequency energy)",
  audio_hammarberg_mean: "Hammarberg index (voice tension / breathiness)",
  audio_jitter: "Voice pitch instability",
  audio_shimmer: "Voice amplitude instability",
  face_au04_mean: "Brow lowerer (furrowing)",
  face_au04_std: "Brow lowerer variability",
  face_au06_mean: "Cheek raiser (smile)",
  face_au06_std: "Cheek raiser variability",
  face_au12_mean: "Lip corner pull (smile)",
  face_au12_std: "Lip corner pull variability",
  face_au15_mean: "Lip corner depress (frown)",
  face_au15_std: "Lip corner depress variability",
  face_au_total_activity: "Overall face expressiveness",
  face_blink_rate_per_min: "Blinks per minute",
  face_detection_rate: "Face detected in % of frames",
  face_gaze_direction_variance: "Eye movement amount",
  face_head_movement_velocity: "Head movement speed",
  face_quality_warning: "Quality warning (1 = low quality)",
  text_word_count: "Total words spoken",
  text_first_person_pronoun_ratio: "I/me/my usage ratio",
  text_sentiment_positive: "Positive tone score",
  text_sentiment_negative: "Negative tone score",
  text_sentiment_neutral: "Neutral tone score",
  text_mean_utterance_length: "Average words per sentence",
  text_lexical_diversity: "Vocabulary variety (0-1)",
  text_speaking_time_seconds: "Speaking duration (seconds)",
  text_language: "Language (0=English, 1=Hindi, 2=Marathi)",
};

function ProgressSection({ status }) {
  const currentStep = status.current_step || 0;
  const progress = Math.min((currentStep / status.total_steps) * 100, 100);

  return (
    <div className="progress-section">
      <h2>Processing Pipeline</h2>
      <p className="filename">File: {status.filename}</p>

      <div className="progress-bar-container">
        <div className="progress-bar" style={{ width: `${progress}%` }}></div>
      </div>
      <p className="step-label">{status.step_label}</p>

      <div className="steps-grid steps-grid-6">
        {STEP_NAMES.slice(0, 6).map((name, i) => {
          const stepNum = i + 1;
          const stepNames = ["Split", "Audio", "Face", "Text", "Emotion", "Screening"];
          const isDone = status.steps_done?.find((s) => s.name === stepNames[i]);
          const isActive = currentStep === stepNum;
          const isPending = currentStep < stepNum;

          let className = "step-card";
          if (isDone) className += " done";
          else if (isActive) className += " active";
          else if (isPending) className += " pending";

          return (
            <div key={i} className={className}>
              <div className="step-icon">{STEP_ICONS[i]}</div>
              <div className="step-name">{name}</div>
              {isDone && (
                <div className="step-count">
                  {isDone.count} {isDone.name === "Emotion" ? "segments" : "features"}
                </div>
              )}
              {isActive && <div className="step-spinner"></div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ScreeningGauge({ screening }) {
  if (!screening) return null;

  const prob = screening.screening_probability;
  const pct = Math.round(prob * 100);
  const risk = screening.risk_level;

  const riskColors = {
    low: "#22c55e",
    moderate: "#f59e0b",
    elevated: "#ef4444",
  };
  const riskLabels = {
    low: "Low Indicator",
    moderate: "Moderate Indicator",
    elevated: "Elevated Indicator",
  };
  const color = riskColors[risk] || "#94a3b8";
  const angle = -90 + (prob * 180);

  return (
    <div className="screening-section">
      <h2>Screening Indicator</h2>
      <div className="screening-card">
        <div className="gauge-container">
          <svg viewBox="0 0 200 120" className="gauge-svg">
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="#eee8ff"
              strokeWidth="16"
              strokeLinecap="round"
            />
            <path
              d="M 20 100 A 80 80 0 0 1 180 100"
              fill="none"
              stroke="url(#gaugeGradient)"
              strokeWidth="16"
              strokeLinecap="round"
              strokeDasharray={`${prob * 251.3} 251.3`}
            />
            <defs>
              <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="50%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#ef4444" />
              </linearGradient>
            </defs>
            <line
              x1="100" y1="100"
              x2={100 + 60 * Math.cos((angle * Math.PI) / 180)}
              y2={100 + 60 * Math.sin((angle * Math.PI) / 180)}
              stroke="#21183b"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="100" cy="100" r="4" fill="#21183b" />
          </svg>
          <div className="gauge-value" style={{ color }}>{pct}%</div>
          <div className="gauge-label" style={{ color }}>{riskLabels[risk]}</div>
        </div>

        {screening.top_features && screening.top_features.length > 0 && (
          <div className="top-features">
            <h4>Key Contributing Features</h4>
            <div className="feature-bars">
              {screening.top_features.slice(0, 5).map((f) => (
                <div key={f.name} className="feature-bar-row">
                  <span className="feature-bar-name">
                    {f.name.replace(/^(audio_|face_|text_)/, "")}
                  </span>
                  <div className="feature-bar-track">
                    <div
                      className="feature-bar-fill"
                      style={{
                        width: `${Math.min(f.importance * 1000, 100)}%`,
                        background: color,
                      }}
                    ></div>
                  </div>
                  <span className="feature-bar-val">{(f.importance * 100).toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <p className="screening-disclaimer">
        This is a screening indicator based on behavioral features, not a clinical diagnosis.
        Please consult a qualified mental health professional for assessment.
      </p>
    </div>
  );
}

function EmotionTimeline({ timeline }) {
  if (!timeline || timeline.length === 0) return null;

  const chartData = timeline.map((entry) => ({
    time: `${Math.floor(entry.time / 60)}:${String(Math.floor(entry.time % 60)).padStart(2, "0")}`,
    ...entry.scores,
  }));

  const emotionSummary = {};
  timeline.forEach((entry) => {
    const e = entry.dominant_emotion;
    emotionSummary[e] = (emotionSummary[e] || 0) + 1;
  });
  const sortedEmotions = Object.entries(emotionSummary)
    .sort((a, b) => b[1] - a[1]);
  const totalSegments = timeline.length;

  return (
    <div className="emotion-section">
      <h2>Emotion Timeline</h2>
      <div className="emotion-card">
        <div className="emotion-summary-row">
          {sortedEmotions.map(([emotion, count]) => (
            <div key={emotion} className="emotion-chip" style={{
              borderColor: EMOTION_COLORS[emotion] || "#94a3b8",
              background: (EMOTION_COLORS[emotion] || "#94a3b8") + "15",
            }}>
              <span className="emotion-dot" style={{
                background: EMOTION_COLORS[emotion] || "#94a3b8",
              }}></span>
              {emotion} ({Math.round((count / totalSegments) * 100)}%)
            </div>
          ))}
        </div>

        <div className="emotion-chart">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={chartData}>
              <XAxis dataKey="time" tick={{ fontSize: 11 }} />
              <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  background: "#fff",
                  border: "1px solid #eee8ff",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              {Object.entries(EMOTION_COLORS).map(([emotion, color]) => (
                <Area
                  key={emotion}
                  type="monotone"
                  dataKey={emotion}
                  stackId="1"
                  stroke={color}
                  fill={color}
                  fillOpacity={0.6}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function SummaryCards({ summary }) {
  return (
    <div className="summary-section">
      <h2>Feature Summary</h2>
      <div className="summary-grid">
        <div className="summary-card face-card">
          <h3>Face</h3>
          <div className="stat">
            <span className="stat-label">Detected</span>
            <span className="stat-value">{summary.face_detected}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Smile (AU12)</span>
            <span className="stat-value">{summary.smile}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Frown (AU15)</span>
            <span className="stat-value">{summary.frown}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Blink rate</span>
            <span className="stat-value">{summary.blink_rate}</span>
          </div>
        </div>

        <div className="summary-card voice-card">
          <h3>Voice</h3>
          <div className="stat">
            <span className="stat-label">Pitch</span>
            <span className="stat-value">{summary.pitch}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Pauses</span>
            <span className="stat-value">{summary.pauses}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Speaking</span>
            <span className="stat-value">
              {summary.speech_duration} / {summary.total_duration}
            </span>
          </div>
        </div>

        <div className="summary-card text-card">
          <h3>Speech</h3>
          <div className="stat">
            <span className="stat-label">Words</span>
            <span className="stat-value">{summary.words}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Negative</span>
            <span className="stat-value">{summary.sentiment_negative}</span>
          </div>
          <div className="stat">
            <span className="stat-label">I/me/my</span>
            <span className="stat-value">{summary.pronoun_ratio}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function FeatureTable({ title, features, icon }) {
  const [expanded, setExpanded] = useState(false);
  const entries = Object.entries(features);
  if (entries.length === 0) return null;

  return (
    <div className="feature-table-section">
      <div
        className="feature-table-header"
        onClick={() => setExpanded(!expanded)}
      >
        <span>
          {icon} {title} ({entries.length} features)
        </span>
        <span>{expanded ? "▲" : "▼"}</span>
      </div>
      {expanded && (
        <table className="feature-table">
          <thead>
            <tr>
              <th>Feature</th>
              <th>Value</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, value]) => (
              <tr key={key}>
                <td className="feature-key">{key}</td>
                <td className="feature-value">
                  {typeof value === "number" ? value.toFixed(4) : value}
                </td>
                <td className="feature-desc">
                  {FEATURE_DESCRIPTIONS[key] || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function ResultsPage({ sessionId, onBack }) {
  const [status, setStatus] = useState(null);
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (!sessionId) return;

    const poll = setInterval(async () => {
      try {
        const res = await axios.get(`${API}/status/${sessionId}`);
        setStatus(res.data);

        if (res.data.status === "complete") {
          clearInterval(poll);
          const resData = await axios.get(`${API}/results/${sessionId}`);
          setResults(resData.data);
        } else if (res.data.status === "failed") {
          clearInterval(poll);
        }
      } catch (err) {
        console.error("Poll error:", err);
      }
    }, 1500);

    return () => clearInterval(poll);
  }, [sessionId]);

  if (!status) {
    return (
      <div className="results-container">
        <div className="loading">
          <div className="spinner"></div>
          <p>Connecting to server...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="results-container">
      <button className="btn btn-back" onClick={onBack}>
        ← Back
      </button>

      <ProgressSection status={status} />

      {status.status === "failed" && (
        <div className="error-box">
          <h3>Processing Failed</h3>
          <p>{status.step_label}</p>
        </div>
      )}

      {results && (
        <>
          <ScreeningGauge screening={results.screening} />
          <EmotionTimeline timeline={results.emotion_timeline} />
          <SummaryCards summary={results.summary} />

          <div className="all-features">
            <h2>All {results.total_features} Features</h2>
            <FeatureTable
              title="Audio Features"
              features={results.audio_features}
              icon="🔊"
            />
            <FeatureTable
              title="Face Features"
              features={results.face_features}
              icon="👤"
            />
            <FeatureTable
              title="Text Features"
              features={results.text_features}
              icon="💬"
            />
          </div>

          {results.warnings.length > 0 && (
            <div className="warnings-box">
              <h3>Warnings</h3>
              {results.warnings.map((w, i) => (
                <p key={i}>⚠ {w}</p>
              ))}
            </div>
          )}

          <div className="disclaimer">
            This is a screening indicator, not a diagnosis. Please consult a
            qualified mental health professional for assessment.
          </div>
        </>
      )}
    </div>
  );
}
