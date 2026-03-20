import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Upload, Play, Pause, Download, Wand2, Type, Music, Video, Loader2, Grid, Zap, Smile, Sparkles, Maximize2, ArrowUpDown, Palette, ToggleLeft, ToggleRight, Camera, Move, Volume2, Scissors, Globe, AlignLeft, AlignCenter, AlignRight, Square, Layers, MousePointer2, RefreshCw, ChevronRight, Check, Image as ImageIcon, Share2, UploadCloud, Key, ChevronLeft } from 'lucide-react';
import { Caption, CaptionStyle, ProcessingStatus, ProcessingStats, StyleConfig, DisplayMode, LanguageMode, TextAlign } from './types';
import { STYLES_CONFIG } from './constants';
import { generateCaptionsFromVideo } from './services/geminiService';
import { extractAudioFromVideo } from './services/audioUtils';
import ProjectSpecs from './components/ProjectSpecs';
import ProcessingChart from './components/ProcessingChart';
import SeoGenerator from './components/SeoGenerator';
import SocialPublisher from './components/SocialPublisher';
import ApiKeySelector from './components/ApiKeySelector';
import lottie from 'lottie-web';

// --- ANIMATION UTILS ---
const pulse = (x: number): number => Math.sin(x * Math.PI);
const lerp = (start: number, end: number, t: number) => start * (1 - t) + end * t;

// --- SOUND ENGINE (Web Audio API) ---
class SoundEngine {
  ctx: AudioContext | null = null;
  masterGain: GainNode | null = null;
  noiseBuffer: AudioBuffer | null = null;
  initialized = false;

  init() {
    if (this.initialized) return;
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.masterGain.gain.value = 0.3;
      const bufferSize = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
      this.initialized = true;
    } catch (e) { console.error(e); }
  }
  setVolume(val: number) { if (this.masterGain) this.masterGain.gain.value = val; }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  playWhoosh() {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(200, t);
    filter.frequency.linearRampToValueAtTime(800, t + 0.1);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.3);
    src.connect(filter); filter.connect(gain); gain.connect(this.masterGain);
    src.start(t); src.stop(t + 0.3);
  }
  playPop() {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.01, t + 0.15);
    osc.connect(gain); gain.connect(this.masterGain);
    osc.start(t); osc.stop(t + 0.15);
  }
}

const App: React.FC = () => {
  // API Key State
  const [apiKey, setApiKey] = useState<string | null>(() => {
    // Prioritize environment key
    const envKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (envKey) return envKey;
    return localStorage.getItem('createrin_api_key');
  });

  const [activeFeature, setActiveFeature] = useState<string | null>(null);

  // Video & Process States
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [status, setStatus] = useState<ProcessingStatus>('IDLE');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [stats, setStats] = useState<ProcessingStats | null>(null);
  const [exportProgress, setExportProgress] = useState(0);

  // UI Tabs & Modals
  const [activeTab, setActiveTab] = useState<'PRESETS' | 'DESIGN'>('PRESETS');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [isSeoModalOpen, setIsSeoModalOpen] = useState(false);
  const [isPublisherOpen, setIsPublisherOpen] = useState(false);

  // Feature Toggles
  const [autoAdjustEnabled, setAutoAdjustEnabled] = useState(true);
  const [autoMotionEnabled, setAutoMotionEnabled] = useState(false);
  const [autoSfxEnabled, setAutoSfxEnabled] = useState(false);
  const [smartCompressionEnabled, setSmartCompressionEnabled] = useState(false);
  const [languageMode, setLanguageMode] = useState<LanguageMode>('AUTO');
  const [sfxVolume, setSfxVolume] = useState<'LOW' | 'MED' | 'HIGH'>('MED');

  // CUSTOM DESIGN OVERRIDES
  const [currentStyle, setCurrentStyle] = useState<CaptionStyle>(CaptionStyle.DEFAULT);
  const [fontFamily, setFontFamily] = useState('Inter, sans-serif');
  const [fontWeight, setFontWeight] = useState<string | number>(800);
  const [fontScale, setFontScale] = useState(1);
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [textAlign, setTextAlign] = useState<TextAlign>('center');
  const [verticalPos, setVerticalPos] = useState(70); // Default safer position (70%)
  const [horizontalPos, setHorizontalPos] = useState(50);
  const [strokeWidth, setStrokeWidth] = useState(0);
  const [strokeColor, setStrokeColor] = useState('#000000');
  const [shadowBlur, setShadowBlur] = useState(4);
  const [shadowOffset, setShadowOffset] = useState(2);
  const [bgEnabled, setBgEnabled] = useState(false);
  const [bgColor, setBgColor] = useState('rgba(0,0,0,0.5)');
  const [bgPadding, setBgPadding] = useState(12);
  const [bgRadius, setBgRadius] = useState(8);
  const [uppercase, setUppercase] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const soundEngine = useRef(new SoundEngine());
  const currentZoomRef = useRef(1.0);
  const lastPlayedCaptionId = useRef<string | null>(null);

  const resetApiKey = () => {
    localStorage.removeItem('createrin_api_key');
    setApiKey(null);
  };

  // Memoized Active Configuration (Preset + Overrides)
  const activeConfig = useMemo(() => {
    const preset = STYLES_CONFIG[currentStyle] || STYLES_CONFIG[CaptionStyle.DEFAULT];
    // If not in AUTO ADJUST mode, we prioritize user overrides
    if (!autoAdjustEnabled || currentStyle === CaptionStyle.CUSTOM) {
        return {
            ...preset,
            fontFamily,
            fontWeight,
            textColor,
            textAlign,
            strokeWidth,
            strokeColor,
            shadowBlur,
            shadowOffsetY: shadowOffset,
            shadowColor: 'rgba(0,0,0,0.8)',
            backgroundColor: bgEnabled ? bgColor : undefined,
            backgroundPadding: bgPadding,
            backgroundBorderRadius: bgRadius,
            uppercase
        };
    }
    return preset;
  }, [currentStyle, autoAdjustEnabled, fontFamily, fontWeight, textColor, textAlign, strokeWidth, strokeColor, shadowBlur, shadowOffset, bgEnabled, bgColor, bgPadding, bgRadius, uppercase]);

  // Sync design state when a preset is selected
  const selectPreset = (key: CaptionStyle) => {
    const p = STYLES_CONFIG[key];
    setCurrentStyle(key);
    setFontFamily(p.fontFamily);
    setFontWeight(p.fontWeight);
    setTextColor(p.textColor);
    setStrokeWidth(p.strokeWidth || 0);
    setStrokeColor(p.strokeColor || '#000000');
    setBgEnabled(!!p.backgroundColor);
    if (p.backgroundColor) setBgColor(p.backgroundColor);
    setBgPadding(p.backgroundPadding || 12);
    setBgRadius(p.backgroundBorderRadius || 8);
    setUppercase(!!p.uppercase);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setVideoSrc(url);
      setVideoFile(file);
      setCaptions([]); setStatus('IDLE'); setStats(null);
      setExportProgress(0);
      
      // Reset defaults on new video
      setFontScale(1);
      setVerticalPos(70);
      setHorizontalPos(50);
      setCurrentStyle(CaptionStyle.DEFAULT);
    }
  };

  const handleGenerateCaptions = async () => {
    if (!videoFile) return;
    setStatus('UPLOADING');
    const startTime = Date.now();
    
    try {
      // Extract audio to reduce payload size and avoid 500 RPC errors
      const { base64: audioBase64, mimeType: audioMimeType } = await extractAudioFromVideo(videoFile);
      
      setStatus('TRANSCRIBING');
      const { captions: genCaps, language } = await generateCaptionsFromVideo(
        audioBase64, 
        audioMimeType, 
        autoAdjustEnabled, 
        smartCompressionEnabled, 
        languageMode,
        currentStyle
      );
      
      setCaptions(genCaps);
      setStats({ 
        transcriptionTime: Date.now() - startTime, 
        wordCount: genCaps.reduce((acc, c) => acc + c.text.split(' ').length, 0), 
        confidenceScore: 92, 
        languageDetected: language 
      });
      setStatus('READY');
      soundEngine.current.init();
    } catch (error) { 
      console.error("Processing Error:", error);
      setStatus('IDLE'); 
      alert("Processing Failed. The video might be too large or the API is temporarily unavailable."); 
    }
  };

  const togglePlay = () => {
    if (videoRef.current) {
        if (isPlaying) {
            videoRef.current.pause();
        } else {
            videoRef.current.play().catch(e => console.error(e));
            soundEngine.current.resume();
        }
        setIsPlaying(!isPlaying);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
        setCurrentTime(videoRef.current.currentTime);
        if (status === 'EXPORTING' && videoRef.current.duration > 0) {
            setExportProgress(Math.round((videoRef.current.currentTime / videoRef.current.duration) * 100));
        }
    }
  };

  const handleExport = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    // 1. Setup State
    setStatus('EXPORTING');
    setIsPlaying(false);
    setExportProgress(0);
    
    // 2. Prepare Video - Force Seek to Start
    video.pause();
    
    // Explicitly wait for seek to complete
    await new Promise<void>((resolve) => {
        const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
        };
        video.addEventListener('seeked', onSeeked);
        video.currentTime = 0;
    });

    // Small buffer to ensure canvas is ready
    await new Promise(r => setTimeout(r, 200));

    // 3. Capture Streams
    const canvasStream = canvas.captureStream(30); // 30 FPS
    
    let audioStream: MediaStream | null = null;
    try {
        const vidAny = video as any;
        if (vidAny.captureStream) {
            audioStream = vidAny.captureStream();
        } else if (vidAny.mozCaptureStream) {
            audioStream = vidAny.mozCaptureStream();
        }
    } catch (e) {
        console.warn("Audio capture not supported on this browser:", e);
    }

    // Compose final stream
    const finalStream = new MediaStream();
    canvasStream.getVideoTracks().forEach(track => finalStream.addTrack(track));
    if (audioStream) {
        audioStream.getAudioTracks().forEach(track => finalStream.addTrack(track));
    }

    // 4. Determine Codec
    const mimeTypes = [
        'video/webm;codecs=vp9,opus', 
        'video/webm;codecs=h264,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm', 
        'video/mp4'
    ];
    const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type));

    if (!mimeType) {
      alert("Your browser does not support video export. Please use Chrome or Edge.");
      setStatus('READY');
      return;
    }

    // 5. Setup Recorder
    const mediaRecorder = new MediaRecorder(finalStream, { 
        mimeType, 
        videoBitsPerSecond: 8000000 // 8 Mbps
    });
    
    const chunks: Blob[] = [];

    mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
        a.download = `createrin-export-${Date.now()}.${ext}`;
        document.body.appendChild(a);
        a.click();
        
        // Cleanup
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 100);
        
        setStatus('READY');
        video.currentTime = 0;
        setIsPlaying(false);
    };

    mediaRecorder.onerror = (e) => {
        console.error("Recording failed", e);
        setStatus('READY');
        alert("Export failed. Please reload and try again.");
    };

    // 6. Start Recording
    mediaRecorder.start();
    
    // 7. Play Video
    video.onended = () => {
        mediaRecorder.stop();
        video.onended = null;
    };

    try {
        await video.play();
    } catch (e) {
        console.error("Export playback failed", e);
        mediaRecorder.stop();
        setStatus('READY');
    }
  };

  const drawCanvas = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderTime = video.currentTime;
    if (canvas.width !== video.videoWidth) {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    }

    const activeCaption = captions.find(c => renderTime >= c.startTime && renderTime <= c.endTime);
    
    // Zoom Logic
    let targetZoom = 1.0;
    if (autoMotionEnabled && activeCaption) {
      targetZoom = activeCaption.customScale && activeCaption.customScale > 1.2 ? 1.15 : 1.05;
      const progress = (renderTime - activeCaption.startTime) / (activeCaption.endTime - activeCaption.startTime);
      targetZoom += progress * 0.05;
    }
    currentZoomRef.current = lerp(currentZoomRef.current, targetZoom, 0.05);

    // SFX Trigger
    if (autoSfxEnabled && isPlaying && activeCaption && lastPlayedCaptionId.current !== activeCaption.id) {
        soundEngine.current.playWhoosh();
        if (activeCaption.customScale! > 1.2) setTimeout(() => soundEngine.current.playPop(), 100);
        lastPlayedCaptionId.current = activeCaption.id;
    } else if (!activeCaption) { lastPlayedCaptionId.current = null; }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(currentZoomRef.current, currentZoomRef.current);
    ctx.translate(-canvas.width / 2, -canvas.height / 2);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (activeCaption) {
      const style = activeConfig;
      let finalFontScale = fontScale;
      let finalVPos = verticalPos;
      let finalHPos = horizontalPos;

      if (autoAdjustEnabled) {
        if (activeCaption.customScale) finalFontScale *= activeCaption.customScale;
        // Adjusted Bottom position to 70% to prevent overflow
        if (activeCaption.customPosition === 'TOP') finalVPos = 15;
        else if (activeCaption.customPosition === 'MIDDLE') finalVPos = 50;
        else if (activeCaption.customPosition === 'BOTTOM') finalVPos = 70; 
      }

      const scaleFactor = (canvas.height / 1000) * finalFontScale;
      const anchorY = canvas.height * (finalVPos / 100);
      const anchorX = canvas.width * (finalHPos / 100);

      if (currentStyle === CaptionStyle.INSTAGRAM_TEMPLATE && activeCaption.text) {
        const elapsed = renderTime - activeCaption.startTime;
        const duration = activeCaption.endTime - activeCaption.startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        const words = activeCaption.text.trim().split(/\s+/);
        const totalWords = words.length;
        
        const activeWordIndex = Math.floor(progress * totalWords);

        let baseFontSize = 90 * scaleFactor;
        
        // Distribute words into up to 3 lines
        const lines: { words: string[], lineIndex: number }[] = [];
        if (totalWords === 1) {
          lines.push({ words: [words[0]], lineIndex: 1 }); // Middle line
        } else if (totalWords === 2) {
          lines.push({ words: [words[0]], lineIndex: 0 }); // Top line
          lines.push({ words: [words[1]], lineIndex: 1 }); // Middle line
        } else if (totalWords === 3) {
          lines.push({ words: [words[0]], lineIndex: 0 });
          lines.push({ words: [words[1]], lineIndex: 1 });
          lines.push({ words: [words[2]], lineIndex: 2 });
        } else if (totalWords === 4) {
          lines.push({ words: [words[0], words[1]], lineIndex: 0 });
          lines.push({ words: [words[2]], lineIndex: 1 });
          lines.push({ words: [words[3]], lineIndex: 2 });
        } else if (totalWords === 5) {
          lines.push({ words: [words[0], words[1]], lineIndex: 0 });
          lines.push({ words: [words[2], words[3]], lineIndex: 1 });
          lines.push({ words: [words[4]], lineIndex: 2 });
        } else {
          // 6 or more
          const l1Count = Math.ceil(totalWords / 3);
          const l2Count = Math.ceil((totalWords - l1Count) / 2);
          lines.push({ words: words.slice(0, l1Count), lineIndex: 0 });
          lines.push({ words: words.slice(l1Count, l1Count + l2Count), lineIndex: 1 });
          lines.push({ words: words.slice(l1Count + l2Count), lineIndex: 2 });
        }

        // Line styles based on vibrant thick colors
        const lineStyles = [
          { sizeMult: 0.7, font: 'italic 800', defaultColor: '#FFDE00', stroke: '#000000', strokeWidth: 8, shadow: '#000000', shadowDepth: 6 }, // Top (Vibrant Yellow)
          { sizeMult: 1.3, font: '900', defaultColor: '#1E4DFF', stroke: '#FFFFFF', strokeWidth: 10, shadow: '#000000', shadowDepth: 8 }, // Middle (Vibrant Blue)
          { sizeMult: 0.8, font: 'italic 900', defaultColor: '#FF2B2B', stroke: '#FFFFFF', strokeWidth: 8, shadow: '#000000', shadowDepth: 6 }  // Bottom (Vibrant Red)
        ];

        // First pass: calculate max width to scale down if necessary
        let maxLineWidth = 0;
        lines.forEach(line => {
          const style = lineStyles[line.lineIndex];
          ctx.font = `${style.font} ${baseFontSize * style.sizeMult}px Montserrat, sans-serif`;
          let lineWidth = 0;
          line.words.forEach(w => {
            lineWidth += ctx.measureText(w.toUpperCase() + " ").width;
          });
          if (lineWidth > maxLineWidth) maxLineWidth = lineWidth;
        });

        const maxWidth = canvas.width * 0.85; // 85% of screen width
        if (maxLineWidth > maxWidth) {
          const fitScale = maxWidth / maxLineWidth;
          baseFontSize *= fitScale; // Scale down base font size
        }

        // Second pass: calculate actual metrics with fitted font size
        let totalHeight = 0;
        const lineMetrics = lines.map(line => {
          const style = lineStyles[line.lineIndex];
          const fontSize = baseFontSize * style.sizeMult;
          ctx.font = `${style.font} ${fontSize}px Montserrat, sans-serif`;
          
          let lineWidth = 0;
          const wordWidths = line.words.map(w => {
            const wWidth = ctx.measureText(w.toUpperCase() + " ").width;
            lineWidth += wWidth;
            return wWidth;
          });
          
          const lineHeight = fontSize * 1.1;
          totalHeight += lineHeight;
          
          return { width: lineWidth, height: lineHeight, wordWidths, fontSize };
        });

        let startY = anchorY - (totalHeight / 2);
        let globalWordIndex = 0;

        lines.forEach((line, lIdx) => {
          const style = lineStyles[line.lineIndex];
          const metrics = lineMetrics[lIdx];
          
          ctx.font = `${style.font} ${metrics.fontSize}px Montserrat, sans-serif`;
          
          // Staggered alignment: Line 0 slightly left, Line 1 center, Line 2 slightly right
          let startX = anchorX - (metrics.width / 2);
          if (line.lineIndex === 0) startX -= baseFontSize * 0.4;
          if (line.lineIndex === 2) startX += baseFontSize * 0.4;

          let currentX = startX;
          const currentY = startY + (metrics.height / 2);

          line.words.forEach((word, wIdx) => {
            const wIndex = globalWordIndex++;
            const isActive = wIndex === activeWordIndex;
            
            // Only draw if it's past or active. Video shows words appearing one by one.
            if (wIndex > activeWordIndex) {
              currentX += metrics.wordWidths[wIdx];
              return; 
            }

            ctx.save();
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';

            let wordScale = 1;
            if (isActive) {
              const wordDuration = duration / totalWords;
              const wordElapsed = elapsed - (wIndex * wordDuration);
              const t = Math.min(wordElapsed / 0.15, 1);
              const c1 = 1.70158;
              const c3 = c1 + 1;
              wordScale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
              wordScale = Math.max(1, Math.min(wordScale, 1.2));
            }

            ctx.translate(currentX + (metrics.wordWidths[wIdx] / 2), currentY);
            ctx.scale(wordScale, wordScale);
            ctx.translate(-(currentX + (metrics.wordWidths[wIdx] / 2)), -currentY);

            const textToDraw = word.toUpperCase();

            let textColor = style.defaultColor;

            // Draw 3D Extrusion (Shadow)
            const shadowDepth = style.shadowDepth * scaleFactor;
            ctx.fillStyle = style.shadow;
            for (let i = shadowDepth; i > 0; i -= 1) {
              ctx.fillText(textToDraw, currentX + i, currentY + i);
              ctx.lineWidth = style.strokeWidth * scaleFactor;
              ctx.strokeStyle = style.shadow;
              ctx.strokeText(textToDraw, currentX + i, currentY + i);
            }

            // Draw Stroke
            ctx.lineWidth = style.strokeWidth * scaleFactor;
            ctx.strokeStyle = style.stroke;
            ctx.strokeText(textToDraw, currentX, currentY);

            // Draw Main Text
            ctx.fillStyle = textColor;
            ctx.fillText(textToDraw, currentX, currentY);

            ctx.restore();
            currentX += metrics.wordWidths[wIdx];
          });

          startY += metrics.height;
        });
      } else if (currentStyle === CaptionStyle.TRENDING && activeCaption.text) {
        const elapsed = renderTime - activeCaption.startTime;
        const duration = activeCaption.endTime - activeCaption.startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        const words = activeCaption.text.trim().split(/\s+/);
        const totalWords = words.length;
        
        // Determine which word is currently "active" based on time progress
        const activeWordIndex = Math.floor(progress * totalWords);

        // Calculate a safe scale factor based on width to prevent overflow
        const baseFontSize = 100 * scaleFactor;
        ctx.font = `900 ${baseFontSize}px Montserrat, sans-serif`;
        
        // Measure total width to center the entire sentence
        let totalWidth = 0;
        const wordMetrics = words.map(word => {
          const metrics = ctx.measureText(word.toUpperCase() + " ");
          totalWidth += metrics.width;
          return metrics.width;
        });

        const maxWidth = canvas.width * 0.90;
        let finalScaleFactor = 1.0;
        if (totalWidth > maxWidth) {
          finalScaleFactor = maxWidth / totalWidth;
        }

        const finalFontSize = baseFontSize * finalScaleFactor;
        ctx.font = `900 ${finalFontSize}px Montserrat, sans-serif`;
        
        // Recalculate total width with final scale
        totalWidth = 0;
        const finalWordWidths = words.map(word => {
          const metrics = ctx.measureText(word.toUpperCase() + " ");
          totalWidth += metrics.width;
          return metrics.width;
        });

        let currentX = anchorX - (totalWidth / 2);

        words.forEach((word, index) => {
          ctx.save();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          
          const isPast = index < activeWordIndex;
          const isActive = index === activeWordIndex;
          const isFuture = index > activeWordIndex;

          let wordScale = 1;
          let yOffset = 0;

          // Animation for the active word
          if (isActive) {
            // Calculate how far along we are in *this specific word's* duration
            const wordDuration = duration / totalWords;
            const wordElapsed = elapsed - (index * wordDuration);
            const t = Math.min(wordElapsed / 0.2, 1); // 0.2s pop animation
            
            const c1 = 1.70158;
            const c3 = c1 + 1;
            wordScale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
            // Cap scale at 1.2 to prevent overlap
            wordScale = Math.max(1, Math.min(wordScale, 1.2)); 
          }

          ctx.translate(currentX + (finalWordWidths[index] / 2), anchorY);
          ctx.scale(wordScale, wordScale);
          ctx.translate(-(currentX + (finalWordWidths[index] / 2)), -anchorY);

          const textToDraw = word.toUpperCase();

          if (isActive) {
            // ACTIVE WORD: Big Blue 3D
            // 3D Extrusion effect
            ctx.fillStyle = "#091E5E"; 
            const depth = 8 * scaleFactor * finalScaleFactor;
            for (let i = depth; i > 0; i -= 1) {
              ctx.fillText(textToDraw, currentX + i, anchorY + i);
            }

            // Main Gradient
            const gradient = ctx.createLinearGradient(currentX, anchorY - finalFontSize/2, currentX, anchorY + finalFontSize/2);
            gradient.addColorStop(0, "#3FA2FF");
            gradient.addColorStop(1, "#1A5BFF");
            ctx.fillStyle = gradient;

            ctx.shadowColor = "rgba(26, 91, 255, 0.8)";
            ctx.shadowBlur = 20 * scaleFactor;
          } else if (isPast) {
            // PAST WORDS: Red
            ctx.fillStyle = "#FF3B3B";
            ctx.shadowColor = "rgba(0,0,0,0.8)";
            ctx.shadowBlur = 6 * scaleFactor;
            ctx.shadowOffsetY = 2 * scaleFactor;
          } else {
            // FUTURE WORDS: White
            ctx.fillStyle = "#FFFFFF";
            ctx.shadowColor = "rgba(0,0,0,0.8)";
            ctx.shadowBlur = 6 * scaleFactor;
            ctx.shadowOffsetY = 2 * scaleFactor;
          }
          
          ctx.fillText(textToDraw, currentX, anchorY);
          ctx.restore();

          currentX += finalWordWidths[index];
        });
      } else if ((currentStyle === CaptionStyle.NEON_IMPACT || currentStyle === CaptionStyle.VIRAL_CREATOR) && activeCaption.text) {
        const isNeon = currentStyle === CaptionStyle.NEON_IMPACT;
        const elapsed = renderTime - activeCaption.startTime;
        
        const words = activeCaption.text.trim().split(/\s+/);
        let secondary = "";
        let primary = "";
        let accent = "";
        
        if (words.length === 1) {
          primary = words[0];
        } else if (words.length === 2) {
          secondary = words[0];
          primary = words[1];
        } else {
          secondary = words[0];
          primary = words[1];
          accent = words.slice(2).join(" ");
        }

        const primaryFontSize = (isNeon ? 90 : 100) * scaleFactor;
        const secondaryFontSize = (isNeon ? 28 : 32) * scaleFactor;
        const accentFontSize = (isNeon ? 26 : 26) * scaleFactor;

        ctx.font = `900 ${primaryFontSize}px 'Anton', sans-serif`;
        const primaryWidth = ctx.measureText(primary.toUpperCase()).width;
        
        ctx.font = `600 ${isNeon ? 'italic ' : ''}${secondaryFontSize}px 'Montserrat', sans-serif`;
        const secondaryWidth = ctx.measureText(secondary).width;

        ctx.font = `700 ${accentFontSize}px '${isNeon ? 'Montserrat' : 'Poppins'}', sans-serif`;
        const accentChars = Array.from(accent.toUpperCase());
        const rawAccentWidth = accentChars.reduce((acc, c) => acc + ctx.measureText(c).width, 0);
        const accentLetterSpacing = 2 * scaleFactor;
        const accentWidth = rawAccentWidth + (accentChars.length > 0 ? (accentChars.length - 1) * accentLetterSpacing : 0);

        const maxWidth = canvas.width * 0.80;
        let fitScale = 1.0;
        const maxTextWidth = Math.max(primaryWidth, secondaryWidth, accentWidth + (48 * scaleFactor)); 
        if (maxTextWidth > maxWidth) {
            fitScale = maxWidth / maxTextWidth;
        }

        const finalPrimSize = primaryFontSize * fitScale;
        const finalSecSize = secondaryFontSize * fitScale;
        const finalAccSize = accentFontSize * fitScale;

        const primHeight = finalPrimSize * 0.85; // Anton is very tall, tighten height
        const secHeight = secondary ? finalSecSize * 0.9 : 0;
        
        const padX = (isNeon ? 20 : 20) * scaleFactor * fitScale;
        const padY = (isNeon ? 8 : 8) * scaleFactor * fitScale;
        const accHeight = accent ? finalAccSize * 1.0 + (padY * 2) : 0;
        
        const gap = 4 * scaleFactor * fitScale; // Reduced gap between lines
        const totalHeight = secHeight + (secondary ? gap : 0) + primHeight + (accent ? gap : 0) + accHeight;

        let currentY = anchorY - (totalHeight / 2);

        const secDelay = 0;
        const primDelay = 0.25;
        const accDelay = 0.50;
        const animDuration = 0.45;

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (secondary) {
            const secElapsed = Math.max(0, elapsed - secDelay);
            const secT = Math.min(secElapsed / animDuration, 1);
            
            const yOffset = (1 - secT) * (-20 * scaleFactor);
            const opacity = secT;

            ctx.save();
            ctx.globalAlpha = opacity;
            ctx.translate(anchorX, currentY + (secHeight / 2) + yOffset);
            
            ctx.font = `600 ${isNeon ? 'italic ' : ''}${finalSecSize}px 'Montserrat', sans-serif`;
            ctx.fillStyle = isNeon ? "#FFD84D" : "#FFFFFF";
            ctx.shadowColor = "rgba(0,0,0,0.6)";
            ctx.shadowBlur = 6 * scaleFactor * fitScale;
            ctx.shadowOffsetY = 3 * scaleFactor * fitScale;
            
            const visualOffsetY = finalSecSize * 0.05;
            ctx.fillText(secondary, 0, visualOffsetY);
            ctx.restore();

            currentY += secHeight + gap;
        }

        if (primary) {
            const primElapsed = Math.max(0, elapsed - primDelay);
            const primT = Math.min(primElapsed / animDuration, 1);
            
            let primScale = 0;
            if (primT > 0) {
                const c1 = 1.70158;
                const c3 = c1 + 1;
                const t = primT;
                primScale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
                primScale = Math.max(0, primScale);
            }

            ctx.save();
            if (primT > 0) {
                ctx.translate(anchorX, currentY + (primHeight / 2));
                ctx.scale(primScale, primScale);
                
                ctx.font = `900 ${finalPrimSize}px 'Anton', sans-serif`;
                const textToDraw = primary.toUpperCase();
                const textW = ctx.measureText(textToDraw).width;
                const visualOffsetY = finalPrimSize * 0.08; // Push down slightly to center visually

                if (isNeon) {
                    // 1. Draw Glow (shadow on fill)
                    ctx.shadowColor = "#FF00C8";
                    ctx.shadowBlur = 25 * scaleFactor * fitScale;
                    ctx.fillStyle = "#FF00C8";
                    ctx.fillText(textToDraw, 0, visualOffsetY);

                    // 2. Draw thick stroke (no shadow)
                    ctx.shadowBlur = 0;
                    ctx.lineWidth = 10 * scaleFactor * fitScale;
                    ctx.strokeStyle = "#000000";
                    ctx.strokeText(textToDraw, 0, visualOffsetY);

                    // 3. Draw gradient fill
                    const gradient = ctx.createLinearGradient(-textW/2, 0, textW/2, 0);
                    gradient.addColorStop(0, "#FF00C8");
                    gradient.addColorStop(1, "#00E5FF");
                    ctx.fillStyle = gradient;
                    ctx.fillText(textToDraw, 0, visualOffsetY);
                } else {
                    // 1. Draw shadow and stroke
                    ctx.shadowColor = "rgba(0,0,0,0.6)";
                    ctx.shadowBlur = 15 * scaleFactor * fitScale;
                    ctx.shadowOffsetY = 8 * scaleFactor * fitScale;

                    ctx.lineWidth = 12 * scaleFactor * fitScale;
                    ctx.strokeStyle = "#000000";
                    ctx.strokeText(textToDraw, 0, visualOffsetY);

                    // 2. Draw fill (no shadow to keep it clean)
                    ctx.shadowBlur = 0;
                    ctx.shadowOffsetY = 0;
                    ctx.fillStyle = "#FFD400";
                    ctx.fillText(textToDraw, 0, visualOffsetY);
                }
            }
            ctx.restore();

            currentY += primHeight + gap;
        }

        if (accent) {
            const accElapsed = Math.max(0, elapsed - accDelay);
            const accT = Math.min(accElapsed / animDuration, 1);
            
            let accScale = 0;
            if (accT > 0) {
                const c1 = 1.70158;
                const c3 = c1 + 1;
                const t = accT;
                accScale = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
                accScale = Math.max(0, accScale);
            }

            ctx.save();
            if (accT > 0) {
                ctx.translate(anchorX, currentY + (accHeight / 2));
                ctx.scale(accScale, accScale);
                
                ctx.font = `700 ${finalAccSize}px '${isNeon ? 'Montserrat' : 'Poppins'}', sans-serif`;
                const textToDraw = accent.toUpperCase();
                
                const letterSpacing = 2 * scaleFactor * fitScale;
                const chars = Array.from(textToDraw);
                let totalTextW = 0;
                const charWidths = chars.map(c => {
                    const w = ctx.measureText(c).width;
                    totalTextW += w + letterSpacing;
                    return w;
                });
                totalTextW -= letterSpacing; 
                
                const bgWidth = totalTextW + (padX * 2);
                const bgHeight = finalAccSize * 1.0 + (padY * 2);
                const radius = (isNeon ? 12 : 10) * scaleFactor * fitScale;

                ctx.fillStyle = isNeon ? "#000000" : "#FF2B2B";
                ctx.beginPath();
                ctx.roundRect(-bgWidth/2, -bgHeight/2, bgWidth, bgHeight, radius);
                ctx.fill();

                ctx.fillStyle = "#FFFFFF";
                let charX = -totalTextW / 2;
                const visualOffsetY = finalAccSize * 0.08;
                chars.forEach((c, i) => {
                    ctx.fillText(c, charX + charWidths[i]/2, visualOffsetY);
                    charX += charWidths[i] + letterSpacing;
                });
            }
            ctx.restore();
        }
      } else {
        const fontSize = style.fontSize * scaleFactor;
        const spaceWidth = fontSize * 0.3;

        ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
        ctx.textAlign = style.textAlign || 'center';
        ctx.textBaseline = 'middle';

        const rawText = style.uppercase ? activeCaption.text.toUpperCase() : activeCaption.text;
        const words = rawText.split(' ');
        const wordCount = words.length;
        const activeWordIndex = Math.min(Math.floor(((renderTime - activeCaption.startTime) / (activeCaption.endTime - activeCaption.startTime)) * wordCount), wordCount - 1);

        const drawWord = (word: string, x: number, y: number, active: boolean, idx: number) => {
          ctx.save();
          ctx.translate(x, y);
          
          if (style.rotationVariance && style.rotationVariance > 0) {
              const rot = (idx % 2 === 0 ? 1 : -1) * style.rotationVariance * (Math.PI / 180);
              ctx.rotate(rot);
          }

          if (active && style.animation === 'POP') ctx.scale(1.15, 1.15);
          
          if (style.backgroundColor) {
            const w = ctx.measureText(word).width;
            const p = style.backgroundPadding! * scaleFactor;
            ctx.fillStyle = style.backgroundColor;
            ctx.beginPath();
            ctx.roundRect(-w/2 - p, -fontSize/2 - p, w + p*2, fontSize + p*2, style.backgroundBorderRadius! * scaleFactor);
            ctx.fill();
          }

          if (style.shadowColor) {
            ctx.shadowColor = style.shadowColor; ctx.shadowBlur = style.shadowBlur! * scaleFactor; ctx.shadowOffsetY = style.shadowOffsetY! * scaleFactor;
          }

          if (style.strokeWidth && style.strokeWidth > 0) {
            ctx.strokeStyle = style.strokeColor!; ctx.lineWidth = style.strokeWidth * scaleFactor; ctx.strokeText(word, 0, 0);
          }

          let fill = active && style.activeTextColor ? style.activeTextColor : style.textColor;
          if (activeConfig.category === 'VIRAL' && activeCaption.wordColors && activeCaption.wordColors[idx]) {
             fill = activeCaption.wordColors[idx];
          }

          ctx.fillStyle = fill;
          ctx.fillText(word, 0, 0);
          ctx.restore();
        };

        if (style.displayMode === 'WORD') {
          drawWord(words[activeWordIndex], anchorX, anchorY, true, activeWordIndex);
        } else {
          const maxWidth = canvas.width * 0.8;
          const lines: { text: string; words: string[]; startIndex: number }[] = [];
          let currentLineWords: string[] = [];
          let currentLineWidth = 0;
          let currentLineStartIndex = 0;

          words.forEach((word, index) => {
             const wWidth = ctx.measureText(word).width;
             const newWidth = currentLineWidth + wWidth + (currentLineWords.length > 0 ? spaceWidth : 0);
             
             if (newWidth > maxWidth && currentLineWords.length > 0) {
                lines.push({ text: currentLineWords.join(' '), words: currentLineWords, startIndex: currentLineStartIndex });
                currentLineWords = [word];
                currentLineWidth = wWidth;
                currentLineStartIndex = index;
             } else {
                currentLineWords.push(word);
                currentLineWidth = newWidth;
             }
          });
          if (currentLineWords.length > 0) {
             lines.push({ text: currentLineWords.join(' '), words: currentLineWords, startIndex: currentLineStartIndex });
          }

          const lineHeight = fontSize * 1.3;
          const totalHeight = lines.length * lineHeight;
          const safeBottom = canvas.height * 0.75; 
          const safeTop = canvas.height * 0.15;

          let effectiveY = anchorY;
          const projectedBottom = effectiveY + (totalHeight / 2);
          const projectedTop = effectiveY - (totalHeight / 2);

          if (projectedBottom > safeBottom) {
              effectiveY = safeBottom - (totalHeight / 2);
          } else if (projectedTop < safeTop) {
              effectiveY = safeTop + (totalHeight / 2);
          }

          let startY = effectiveY - (totalHeight / 2) + (lineHeight / 2);

          lines.forEach((line) => {
             const lineWidth = ctx.measureText(line.text).width;
             let curX = anchorX - (style.textAlign === 'center' ? lineWidth / 2 : style.textAlign === 'right' ? lineWidth : 0);
             
             line.words.forEach((w, i) => {
                const globalIndex = line.startIndex + i;
                const wWidth = ctx.measureText(w).width;
                drawWord(w, curX + wWidth / 2, startY, globalIndex === activeWordIndex, globalIndex);
                curX += wWidth + spaceWidth;
             });
             startY += lineHeight;
          });
        }
      }
    }
    
    // Draw Export Watermark
    if (status === 'EXPORTING') {
       ctx.save();
       const logoText = "createrin.com";
       const logoFontSize = Math.max(24, canvas.height * 0.04); 
       const padding = Math.max(20, canvas.height * 0.03);
       ctx.font = `900 ${logoFontSize}px 'Inter', sans-serif`;
       ctx.textAlign = 'right';
       ctx.textBaseline = 'top';
       ctx.shadowColor = "rgba(0,0,0,0.5)";
       ctx.shadowBlur = 4;
       ctx.shadowOffsetY = 2;
       ctx.fillStyle = "#3b82f6";
       ctx.globalAlpha = 0.8;
       ctx.fillText(logoText, canvas.width - padding, padding);
       ctx.restore();
    }

  }, [captions, activeConfig, fontScale, verticalPos, horizontalPos, autoAdjustEnabled, isPlaying, autoMotionEnabled, autoSfxEnabled, status, currentStyle]);

  useEffect(() => {
    const loop = () => { drawCanvas(); requestAnimationFrame(loop); };
    loop();
  }, [drawCanvas]);

  if (!apiKey && !process.env.GEMINI_API_KEY && !process.env.API_KEY) {
    return <ApiKeySelector onSelect={(k) => {
      localStorage.setItem('createrin_api_key', k);
      setApiKey(k);
    }} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#121212] text-white font-sans overflow-hidden">
      
      {/* MODALS */}
      
      {isSeoModalOpen && (
          <SeoGenerator 
            captions={captions}
            onClose={() => setIsSeoModalOpen(false)}
          />
      )}

      {isPublisherOpen && videoSrc && (
          <SocialPublisher
            videoSrc={videoSrc}
            onClose={() => setIsPublisherOpen(false)}
            captions={captions}
          />
      )}

      {/* Simplified Header */}
      <header className="border-b border-gray-800 p-4 flex justify-between items-center bg-[#1a1a1a] z-50 shadow-lg">
        <div className="flex items-center gap-4">
          {activeFeature && (
            <button 
              onClick={() => setActiveFeature(null)}
              className="p-2 hover:bg-white/5 rounded-xl transition-colors text-gray-400 hover:text-white"
              title="Back to Home"
            >
              <ChevronLeft size={20} />
            </button>
          )}
          <div className="relative flex items-center">
            {/* Logo Image */}
            <img 
              src="https://createrin.com/wp-content/uploads/2025/03/createrin_logo.jpg" 
              alt="Createrin" 
              className="h-10 w-auto rounded-lg object-contain bg-white"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
                // Show text fallback when image fails
                const fallback = document.getElementById('logo-fallback-text');
                if (fallback) fallback.classList.remove('hidden');
              }}
            />
            {/* Text Fallback (Hidden by default, shown via onError) */}
            <h1 id="logo-fallback-text" className="hidden text-3xl font-black tracking-tight text-[#009ca6] leading-none">
              createrin
            </h1>
          </div>
          <div className="flex bg-gray-900 p-1 rounded-xl border border-gray-800 ml-4">
            <button 
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-2 bg-blue-600 text-white shadow-lg`}
            >
              <Video size={14} /> Video
            </button>
          </div>
          <button 
            onClick={resetApiKey}
            className="p-1.5 bg-gray-800 hover:bg-red-900/50 rounded-lg text-gray-500 hover:text-red-400 transition-colors"
            title="Reset API Key"
          >
            <Key size={12} />
          </button>
        </div>
        <div className="flex items-center gap-3">
          {status === 'READY' && (
            <>
              <button 
                onClick={() => setIsSeoModalOpen(true)}
                className="flex items-center gap-2 bg-gray-800 text-white hover:bg-gray-700 px-4 py-2.5 rounded-full font-bold transition-all text-xs border border-gray-700"
              >
                <Share2 size={16} /> <span className="hidden sm:inline">SEO</span>
              </button>
              <button 
                onClick={() => setIsPublisherOpen(true)}
                className="flex items-center gap-2 bg-blue-600 text-white hover:bg-blue-500 px-4 py-2.5 rounded-full font-bold transition-all text-xs border border-blue-500 shadow-lg shadow-blue-600/20"
              >
                <UploadCloud size={16} /> <span className="hidden sm:inline">Publish</span>
              </button>
              <button 
                onClick={handleExport} 
                className="flex items-center gap-2 bg-white text-black hover:bg-gray-200 px-6 py-2.5 rounded-full font-black transition-all text-sm shadow-xl active:scale-95"
              >
                <Download size={18} /> <span className="hidden sm:inline">Export</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      {!activeFeature ? (
        <main className="flex-1 flex flex-col items-center justify-center p-6 bg-[#0a0a0a] overflow-y-auto custom-scrollbar">
          <div className="max-w-4xl w-full space-y-12 py-12">
            <div className="text-center space-y-4">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-black uppercase tracking-widest animate-pulse">
                <Sparkles size={14} /> Beta Access
              </div>
              <h1 className="text-6xl md:text-8xl font-black tracking-tighter text-white leading-none">
                SELECT YOUR <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-500 to-purple-600">MAGIC</span>
              </h1>
              <p className="text-gray-500 text-lg max-w-xl mx-auto font-medium">
                Choose a professional AI tool to start your creative journey.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                { id: 'CAPTIONS', title: 'Viral Captions', desc: 'Auto-transcribe & style with viral presets.', icon: <Type size={32} />, color: 'from-blue-500 to-cyan-400' },
                { id: 'SEO', title: 'SEO Metadata', desc: 'Generate viral titles, tags & descriptions.', icon: <Globe size={32} />, color: 'from-emerald-500 to-teal-400' },
                { id: 'PUBLISH', title: 'Social Publisher', desc: 'Directly post to IG, TikTok & YouTube.', icon: <Share2 size={32} />, color: 'from-orange-500 to-yellow-400' },
                { id: 'AUTOMATION', title: 'AI Automation', desc: 'Smart DM & comment auto-replies.', icon: <Zap size={32} />, color: 'from-indigo-500 to-blue-600' }
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    setActiveFeature(f.id);
                  }}
                  className="group relative p-8 rounded-[32px] bg-[#121212] border border-gray-800 hover:border-gray-600 transition-all text-left overflow-hidden active:scale-95"
                >
                  <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${f.color} opacity-0 group-hover:opacity-10 blur-3xl transition-opacity`} />
                  <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${f.color} flex items-center justify-center text-white mb-6 shadow-lg shadow-black/20 group-hover:scale-110 transition-transform`}>
                    {f.icon}
                  </div>
                  <h3 className="text-2xl font-black text-white mb-2 tracking-tight">{f.title}</h3>
                  <p className="text-gray-500 text-sm leading-relaxed font-medium">{f.desc}</p>
                  <div className="mt-6 flex items-center gap-2 text-xs font-black text-blue-500 uppercase tracking-widest opacity-0 group-hover:opacity-100 transition-opacity">
                    Launch Tool <ChevronRight size={14} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
        {/* Main Preview Area */}
        <div className="flex-1 flex items-center justify-center bg-[#050505] relative overflow-hidden p-4 lg:p-8">
          {/* Background Grid Pattern */}
          <div className="absolute inset-0 opacity-20 pointer-events-none" 
               style={{ backgroundImage: 'radial-gradient(#333 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
          </div>

          {!videoSrc ? (
            <div className="z-10 w-full max-w-md aspect-[3/4] border-2 border-dashed border-gray-800 rounded-[2rem] flex flex-col items-center justify-center text-gray-500 bg-[#151515]/50 backdrop-blur-sm group transition-all hover:border-blue-500/50 hover:bg-[#151515]">
              <div className="w-24 h-24 bg-gradient-to-tr from-gray-800 to-gray-900 rounded-full flex items-center justify-center mb-8 border border-gray-700 shadow-2xl group-hover:scale-110 transition-transform duration-300">
                <Upload size={40} className="text-gray-400 group-hover:text-blue-400 transition-colors" />
              </div>
              <h2 className="text-2xl font-black text-white mb-3">Upload Video</h2>
              <p className="text-sm text-gray-500 mb-8 px-12 text-center leading-relaxed">
                Drag & drop or select a vertical video (9:16) for Reels, TikTok, or Shorts.
              </p>
              <div className="flex flex-col gap-3 w-full px-12">
                <label className="w-full bg-blue-600 hover:bg-blue-500 text-white py-3.5 rounded-xl font-bold cursor-pointer active:scale-95 transition-all shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2">
                  <Video size={18} />
                  Select File
                  <input type="file" accept="video/*" onChange={handleFileUpload} className="hidden" />
                </label>
                <button 
                  onClick={async () => {
                    const sampleUrl = '/test video.mp4';
                    setStatus('IDLE');
                    try {
                      const response = await fetch(sampleUrl);
                      if (!response.ok) throw new Error('Local file not found via fetch');
                      const blob = await response.blob();
                      const file = new File([blob], "test video.mp4", { type: "video/mp4" });
                      setVideoFile(file);
                      const objectUrl = URL.createObjectURL(file);
                      setVideoSrc(objectUrl);
                    } catch (e) {
                      console.error("Failed to load local sample video, trying remote fallback", e);
                      const remoteUrl = 'https://storage.googleapis.com/generativeai-downloads/images/test%20video.mp4';
                      setVideoSrc(remoteUrl);
                    }
                  }}
                  className="w-full bg-gray-800 hover:bg-gray-700 text-gray-300 py-3.5 rounded-xl font-bold active:scale-95 transition-all border border-gray-700 flex items-center justify-center gap-2"
                >
                  <Zap size={16} className="text-yellow-500" />
                  Use Sample Video
                </button>
              </div>
            </div>
          ) : (
            <div className="relative h-full max-h-[85vh] aspect-[9/16] bg-black rounded-[2rem] shadow-2xl overflow-hidden border-[6px] border-[#222] ring-1 ring-white/10 z-20">
              <video 
                ref={videoRef} 
                src={videoSrc} 
                className="absolute inset-0 w-full h-full object-cover hidden" 
                onTimeUpdate={handleTimeUpdate} 
                onLoadedData={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = 0.1; // Force a frame load
                  }
                }}
                crossOrigin="anonymous"
                playsInline
                preload="auto"
              />
              <canvas 
                ref={canvasRef} 
                className="w-full h-full object-contain cursor-pointer" 
                onClick={togglePlay} 
              />
              
              {/* Overlay Controls */}
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-4 px-6 py-3 bg-black/60 backdrop-blur-md rounded-full border border-white/10 transition-opacity hover:opacity-100 opacity-0 group-hover:opacity-100">
                 <button onClick={togglePlay} className="text-white hover:text-blue-400 transition-colors">
                    {isPlaying ? <Pause size={24} fill="currentColor" /> : <Play size={24} fill="currentColor" />}
                 </button>
              </div>

              {(status === 'UPLOADING' || status === 'TRANSCRIBING' || status === 'EXPORTING') && (
                <div className="absolute inset-0 bg-black/80 z-50 flex flex-col items-center justify-center text-center p-8 backdrop-blur-md">
                  <div className="relative mb-6">
                    <div className="absolute inset-0 bg-blue-500/20 blur-xl rounded-full"></div>
                    <Loader2 size={56} className="animate-spin text-blue-500 relative z-10" />
                  </div>
                  <h3 className="text-xl font-black text-white mb-2 tracking-tight">
                    {status === 'EXPORTING' ? 'Finalizing Video...' : (status === 'UPLOADING' ? 'Uploading Media...' : 'AI Transcribing...')}
                  </h3>
                  <p className="text-gray-400 text-xs font-medium max-w-[200px]">
                    {status === 'EXPORTING' ? `Burning captions: ${exportProgress}%` : 'Analyzing speech patterns and generating viral captions.'}
                  </p>
                </div>
              )}
              
              {status === 'READY' && !isPlaying && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
                  <div className="w-20 h-20 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center border border-white/30 shadow-2xl animate-pulse">
                    <Play size={36} className="text-white fill-white ml-2" />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <div className="w-full lg:w-[420px] bg-[#161616] border-l border-gray-800 flex flex-col z-30 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
          
          {/* Initial Generation State */}
          {videoSrc && status === 'IDLE' && (
             <div className="flex-1 p-8 flex flex-col justify-center space-y-8">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-black text-gray-500 uppercase tracking-widest mb-2">
                     <Globe size={14} className="text-blue-500" /> Source Language
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { id: 'AUTO', label: 'Auto Detect', desc: 'Best for mixed audio' },
                      { id: 'ENGLISH', label: 'English Only', desc: 'Strict English output' },
                      { id: 'PURE_TELUGU', label: 'Pure Telugu', desc: 'Telugu script only' },
                      { id: 'TELGLISH', label: 'Telglish', desc: 'Telugu + English script' }
                    ].map(m => (
                      <button 
                        key={m.id} 
                        onClick={() => setLanguageMode(m.id as any)} 
                        className={`p-4 rounded-2xl border text-left transition-all relative overflow-hidden group ${languageMode === m.id ? 'bg-blue-600 border-blue-500 shadow-lg shadow-blue-500/20' : 'bg-gray-900 border-gray-800 hover:border-gray-700'}`}
                      >
                        <div className={`font-bold text-sm mb-1 ${languageMode === m.id ? 'text-white' : 'text-gray-300'}`}>{m.label}</div>
                        <div className={`text-[10px] ${languageMode === m.id ? 'text-blue-200' : 'text-gray-600'}`}>{m.desc}</div>
                        {languageMode === m.id && <div className="absolute top-2 right-2"><Check size={14} /></div>}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                   <div className="flex items-center gap-2 text-xs font-black text-gray-500 uppercase tracking-widest mb-2">
                      <Sparkles size={14} className="text-purple-500" /> AI Enhancements
                   </div>
                   <div className="space-y-3">
                     {[
                       { id: 'adj', label: 'Auto Framing', icon: <Wand2 size={18}/>, state: autoAdjustEnabled, toggle: setAutoAdjustEnabled, desc: 'Smartly positions text to avoid faces' },
                       { id: 'comp', label: 'Smart Brevity', icon: <Scissors size={18}/>, state: smartCompressionEnabled, toggle: setSmartCompressionEnabled, desc: 'Shortens sentences for higher retention' }
                     ].map(f => (
                       <button 
                        key={f.id} 
                        onClick={() => f.toggle(!f.state)}
                        className={`w-full p-4 rounded-2xl border flex items-center justify-between transition-all ${f.state ? 'bg-gray-800 border-blue-500/50' : 'bg-gray-900 border-gray-800 hover:border-gray-700'}`}
                       >
                         <div className="flex items-center gap-4">
                           <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${f.state ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-800 text-gray-600'}`}>{f.icon}</div>
                           <div className="text-left">
                             <p className={`text-sm font-bold ${f.state ? 'text-white' : 'text-gray-400'}`}>{f.label}</p>
                             <p className="text-[10px] text-gray-500">{f.desc}</p>
                           </div>
                         </div>
                         <div className={`w-6 h-6 rounded-full border flex items-center justify-center ${f.state ? 'bg-blue-500 border-blue-500' : 'border-gray-700'}`}>
                           {f.state && <Check size={14} className="text-white" />}
                         </div>
                       </button>
                     ))}
                   </div>
                </div>

                <button 
                  onClick={handleGenerateCaptions} 
                  className="w-full bg-white text-black py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-3 active:scale-95 transition-all shadow-xl hover:bg-gray-200"
                >
                  <Sparkles size={20} className="text-yellow-500 fill-yellow-500" /> 
                  Generate Captions
                </button>
             </div>
          )}

          {status === 'READY' && (
            <div className="flex flex-col h-full">
              {/* Tab Header */}
              <div className="flex border-b border-gray-800 bg-[#161616] sticky top-0 z-10">
                 <button onClick={() => setActiveTab('PRESETS')} className={`flex-1 py-4 text-xs font-black uppercase tracking-widest border-b-2 transition-all ${activeTab === 'PRESETS' ? 'text-white border-blue-500 bg-gray-800' : 'text-gray-500 border-transparent hover:text-gray-300'}`}>Templates</button>
                 <button onClick={() => setActiveTab('DESIGN')} className={`flex-1 py-4 text-xs font-black uppercase tracking-widest border-b-2 transition-all ${activeTab === 'DESIGN' ? 'text-white border-blue-500 bg-gray-800' : 'text-gray-500 border-transparent hover:text-gray-300'}`}>Customize</button>
              </div>

              <div className="flex-1 overflow-y-auto custom-scrollbar p-6 bg-[#121212]">
                {activeTab === 'PRESETS' ? (
                  <div className="space-y-6">
                    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                      {['ALL', 'TRENDING', 'BOLD', 'NEON', 'MINIMAL', 'ART', 'GLOW', 'HIGHLIGHT', 'KINETIC', 'VIRAL'].map(cat => (
                        <button key={cat} onClick={() => setFilterCategory(cat)} className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest border transition-all whitespace-nowrap ${filterCategory === cat ? 'bg-white text-black border-white' : 'bg-gray-800 text-gray-500 border-gray-700 hover:border-gray-500'}`}>{cat}</button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      {Object.entries(STYLES_CONFIG)
                        .filter(([_, config]) => filterCategory === 'ALL' || config.category === filterCategory)
                        .map(([key, config]) => (
                        <button key={key} onClick={() => selectPreset(key as CaptionStyle)} className={`p-4 rounded-2xl border transition-all text-left group relative overflow-hidden ${currentStyle === key ? 'bg-gray-800 border-blue-500 ring-1 ring-blue-500' : 'bg-gray-900 border-gray-800 hover:border-gray-700'}`}>
                          <div className="w-full aspect-[2/1] rounded-lg flex items-center justify-center text-2xl font-black mb-3 bg-[#000000]" style={{ background: config.gradientColors ? `linear-gradient(45deg, ${config.gradientColors.join(',')})` : '#000', color: config.textColor, fontFamily: config.fontFamily }}>
                             <span style={{ 
                                textShadow: config.shadowBlur ? `0 0 ${config.shadowBlur}px ${config.shadowColor}` : 'none',
                                WebkitTextStroke: config.strokeWidth ? `${config.strokeWidth/2}px ${config.strokeColor}` : 'none'
                             }}>Aa</span>
                          </div>
                          <p className={`text-[11px] font-bold uppercase truncate ${currentStyle === key ? 'text-white' : 'text-gray-400'}`}>{config.name}</p>
                          <div className="mt-2 flex gap-1">
                            <span className="text-[8px] px-1.5 py-0.5 rounded bg-black/40 text-gray-500 font-bold uppercase">{config.displayMode}</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-8 pb-10">
                    {/* Typography Group */}
                    <section className="space-y-4">
                       <div className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-800 pb-2"><Type size={14} className="text-blue-500" /> Typography</div>
                       <div className="grid grid-cols-1 gap-4">
                          <div className="space-y-2">
                             <label className="text-[10px] font-bold text-gray-500 uppercase">Font Family</label>
                             <select value={fontFamily} onChange={e => setFontFamily(e.target.value)} className="w-full bg-gray-900 border border-gray-800 p-3 rounded-xl text-sm font-medium focus:ring-1 focus:ring-blue-500 outline-none text-white">
                                <option value="Inter, sans-serif">Modern Sans (Inter)</option>
                                <option value="Montserrat, sans-serif">Bold Dynamic (Montserrat)</option>
                                <option value="Bangers, cursive">Comic/Hero (Bangers)</option>
                                <option value="Orbitron, sans-serif">Sci-Fi (Orbitron)</option>
                                <option value="Caveat, cursive">Handwritten (Caveat)</option>
                                <option value="'Titan One', cursive">Bubble/3D (Titan One)</option>
                             </select>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                             <div className="space-y-2">
                                <label className="flex justify-between text-[10px] font-bold text-gray-500 uppercase">Size <span>{Math.round(fontScale*100)}%</span></label>
                                <input type="range" min="0.5" max="2.5" step="0.1" value={fontScale} onChange={e => setFontScale(parseFloat(e.target.value))} className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-blue-500" />
                             </div>
                             <div className="space-y-2">
                                <label className="flex justify-between text-[10px] font-bold text-gray-500 uppercase">Weight <span>{fontWeight}</span></label>
                                <select value={fontWeight} onChange={e => setFontWeight(e.target.value)} className="w-full bg-gray-900 border border-gray-800 p-2 rounded-lg text-xs font-bold outline-none text-white">
                                   {[400, 600, 800, 900].map(w => <option key={w} value={w}>{w}</option>)}
                                </select>
                             </div>
                          </div>
                          <div className="flex gap-2">
                             <button onClick={() => setUppercase(!uppercase)} className={`flex-1 py-3 rounded-xl text-[10px] font-black border transition-all ${uppercase ? 'bg-blue-600 border-blue-500 text-white' : 'bg-gray-900 border-gray-800 text-gray-500'}`}>ABC</button>
                             <div className="flex flex-[2] rounded-xl overflow-hidden border border-gray-800 bg-gray-900">
                                {[
                                   { id: 'left', icon: <AlignLeft size={16}/> },
                                   { id: 'center', icon: <AlignCenter size={16}/> },
                                   { id: 'right', icon: <AlignRight size={16}/> }
                                ].map(a => (
                                   <button key={a.id} onClick={() => setTextAlign(a.id as any)} className={`flex-1 flex items-center justify-center transition-colors ${textAlign === a.id ? 'bg-gray-700 text-white' : 'text-gray-500 hover:text-gray-300'}`}>{a.icon}</button>
                                ))}
                             </div>
                          </div>
                       </div>
                    </section>

                    {/* Colors & Appearance */}
                    <section className="space-y-4">
                       <div className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-800 pb-2"><Palette size={14} className="text-pink-500" /> Appearance</div>
                       <div className="space-y-4 bg-gray-800/30 p-4 rounded-2xl border border-gray-800/50">
                          <div className="flex items-center justify-between">
                             <span className="text-[10px] font-bold text-gray-400 uppercase">Text Color</span>
                             <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-full border border-gray-600 overflow-hidden relative">
                                  <input type="color" value={textColor} onChange={e => setTextColor(e.target.value)} className="absolute inset-0 w-[150%] h-[150%] -top-[25%] -left-[25%] p-0 cursor-pointer" />
                                </div>
                                <span className="text-[10px] font-mono text-gray-500 uppercase">{textColor}</span>
                             </div>
                          </div>
                          <div className="space-y-3 pt-2 border-t border-gray-700/50">
                             <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold text-gray-400 uppercase">Stroke Width</span>
                                <input type="range" min="0" max="15" step="1" value={strokeWidth} onChange={e => setStrokeWidth(parseInt(e.target.value))} className="w-32 h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-pink-500" />
                             </div>
                             {strokeWidth > 0 && (
                               <div className="flex items-center justify-between pl-2">
                                  <span className="text-[10px] text-gray-500 uppercase">Stroke Color</span>
                                  <div className="w-6 h-6 rounded border border-gray-600 overflow-hidden relative">
                                     <input type="color" value={strokeColor} onChange={e => setStrokeColor(e.target.value)} className="absolute inset-0 w-[150%] h-[150%] -top-[25%] -left-[25%] p-0 cursor-pointer" />
                                  </div>
                               </div>
                             )}
                          </div>
                       </div>
                    </section>

                    {/* Background */}
                    <section className="space-y-4">
                       <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                          <div className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest"><Square size={14} className="text-green-500" /> Background</div>
                          <button onClick={() => setBgEnabled(!bgEnabled)}>{bgEnabled ? <ToggleRight size={28} className="text-green-500" /> : <ToggleLeft size={28} className="text-gray-700" />}</button>
                       </div>
                       {bgEnabled && (
                         <div className="space-y-4 bg-gray-800/30 p-4 rounded-2xl border border-gray-800/50 animate-in fade-in slide-in-from-top-2">
                            <div className="flex items-center justify-between">
                               <span className="text-[10px] font-bold text-gray-400 uppercase">BG Color</span>
                               <div className="w-8 h-8 rounded border border-gray-600 overflow-hidden relative">
                                   <input type="color" value={bgColor.startsWith('rgba') ? '#000000' : bgColor} onChange={e => setBgColor(e.target.value)} className="absolute inset-0 w-[150%] h-[150%] -top-[25%] -left-[25%] p-0 cursor-pointer" />
                               </div>
                            </div>
                            <div className="space-y-2">
                               <label className="flex justify-between text-[10px] text-gray-500">Padding <span>{bgPadding}px</span></label>
                               <input type="range" min="0" max="40" step="1" value={bgPadding} onChange={e => setBgPadding(parseInt(e.target.value))} className="w-full h-1 bg-gray-800 rounded-lg accent-green-500" />
                            </div>
                            <div className="space-y-2">
                               <label className="flex justify-between text-[10px] text-gray-500">Radius <span>{bgRadius}px</span></label>
                               <input type="range" min="0" max="50" step="1" value={bgRadius} onChange={e => setBgRadius(parseInt(e.target.value))} className="w-full h-1 bg-gray-800 rounded-lg accent-green-500" />
                            </div>
                         </div>
                       )}
                    </section>

                    {/* Position */}
                    <section className="space-y-4">
                       <div className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest border-b border-gray-800 pb-2"><MousePointer2 size={14} className="text-purple-500" /> Layout</div>
                       <div className="space-y-4 bg-gray-800/30 p-4 rounded-2xl border border-gray-800/50">
                          <div className="space-y-2">
                             <label className="flex justify-between text-[10px] text-gray-500">Vertical Position <span>{verticalPos}%</span></label>
                             <input type="range" min="10" max="90" step="1" value={verticalPos} onChange={e => setVerticalPos(parseInt(e.target.value))} className="w-full h-1 bg-gray-800 rounded-lg accent-purple-500 cursor-pointer" />
                             <div className="flex justify-between text-[9px] text-gray-600 px-1">
                                <span>Top</span>
                                <span>Center</span>
                                <span>Bottom</span>
                             </div>
                          </div>
                          <div className="space-y-2 mt-4">
                             <label className="flex justify-between text-[10px] text-gray-500">Horizontal Offset <span>{horizontalPos}%</span></label>
                             <input type="range" min="10" max="90" step="1" value={horizontalPos} onChange={e => setHorizontalPos(parseInt(e.target.value))} className="w-full h-1 bg-gray-800 rounded-lg accent-purple-500 cursor-pointer" />
                          </div>
                       </div>
                    </section>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
      )}
    </div>
  );
};

export default App;