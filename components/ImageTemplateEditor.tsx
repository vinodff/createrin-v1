import React, { useState, useRef } from 'react';
import { Upload, Download, Loader2, Sparkles, Image as ImageIcon, ChevronRight, Check, Wand2, RefreshCw, X, Zap } from 'lucide-react';
import { IMAGE_EDIT_TEMPLATES } from '../constants';
import { ImageEditTemplate } from '../types';
import { editImageWithTemplate } from '../services/geminiService';

interface ImageTemplateEditorProps {
  onClose?: () => void;
}

const ImageTemplateEditor: React.FC<ImageTemplateEditorProps> = ({ onClose }) => {
  const [selectedTemplate, setSelectedTemplate] = useState<ImageEditTemplate | null>(null);
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [editedImage, setEditedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSourceFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setSourceImage(reader.result as string);
        setEditedImage(null);
        setError(null);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleGenerate = async () => {
    if (!sourceImage || !selectedTemplate || !sourceFile) return;

    setIsProcessing(true);
    setError(null);
    try {
      const base64 = sourceImage.split(',')[1];
      const result = await editImageWithTemplate(base64, sourceFile.type, selectedTemplate);
      setEditedImage(result);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to edit image. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!editedImage) return;
    const link = document.createElement('a');
    link.href = editedImage;
    link.download = `edited-${selectedTemplate?.id || 'image'}-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const reset = () => {
    setSourceImage(null);
    setSourceFile(null);
    setEditedImage(null);
    setSelectedTemplate(null);
    setError(null);
  };

  return (
    <div className="flex flex-col h-full bg-[#121212] text-white overflow-hidden">
      {/* Header */}
      <div className="p-6 border-b border-gray-800 flex justify-between items-center bg-[#1a1a1a]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-purple-600/20 rounded-xl flex items-center justify-center text-purple-400">
            <Sparkles size={24} />
          </div>
          <div>
            <h2 className="text-xl font-black tracking-tight">AI Image Editor</h2>
            <p className="text-xs text-gray-500 font-medium">Transform images with trending templates</p>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="p-2 hover:bg-gray-800 rounded-full transition-colors">
            <X size={20} />
          </button>
        )}
      </div>

      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Preview Area */}
        <div className="flex-1 p-6 lg:p-10 flex flex-col items-center justify-center bg-[#050505] relative overflow-y-auto">
          <div className="absolute inset-0 opacity-10 pointer-events-none" 
               style={{ backgroundImage: 'radial-gradient(#333 1px, transparent 1px)', backgroundSize: '32px 32px' }}>
          </div>

          {!sourceImage ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="w-full max-w-xl aspect-square border-2 border-dashed border-gray-800 rounded-[2.5rem] flex flex-col items-center justify-center text-gray-500 bg-[#151515]/50 backdrop-blur-sm group transition-all hover:border-purple-500/50 hover:bg-[#151515] cursor-pointer"
            >
              <div className="w-20 h-20 bg-gradient-to-tr from-gray-800 to-gray-900 rounded-3xl flex items-center justify-center mb-6 border border-gray-700 shadow-2xl group-hover:scale-110 transition-transform duration-300">
                <Upload size={32} className="text-gray-400 group-hover:text-purple-400 transition-colors" />
              </div>
              <div className="flex flex-col gap-3 w-full max-w-xs">
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full bg-purple-600 hover:bg-purple-500 text-white py-3.5 rounded-xl font-bold active:scale-95 transition-all shadow-lg shadow-purple-600/20 flex items-center justify-center gap-2"
                >
                  <Upload size={18} />
                  Upload Image
                </button>
                <button 
                  onClick={async () => {
                    const sampleUrl = 'https://picsum.photos/seed/portrait/800/800';
                    setIsProcessing(true);
                    try {
                      const response = await fetch(sampleUrl);
                      const blob = await response.blob();
                      const file = new File([blob], "sample_image.jpg", { type: "image/jpeg" });
                      setSourceFile(file);
                      const reader = new FileReader();
                      reader.onloadend = () => {
                        setSourceImage(reader.result as string);
                        setEditedImage(null);
                        setError(null);
                        setIsProcessing(false);
                      };
                      reader.readAsDataURL(file);
                    } catch (e) {
                      console.error("Failed to load sample image", e);
                      setIsProcessing(false);
                    }
                  }}
                  className="w-full bg-gray-800 hover:bg-gray-700 text-gray-300 py-3.5 rounded-xl font-bold active:scale-95 transition-all border border-gray-700 flex items-center justify-center gap-2"
                >
                  <Zap size={16} className="text-yellow-500" />
                  Use Sample Image
                </button>
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/*" 
                className="hidden" 
              />
            </div>
          ) : (
            <div className="w-full max-w-4xl flex flex-col gap-6 z-10">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Original */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-black uppercase tracking-widest text-gray-500">Original</span>
                    <button onClick={reset} className="text-[10px] font-bold text-gray-500 hover:text-white flex items-center gap-1">
                      <RefreshCw size={10} /> Change
                    </button>
                  </div>
                  <div className="aspect-square rounded-3xl overflow-hidden border border-gray-800 bg-black shadow-2xl">
                    <img src={sourceImage} alt="Original" className="w-full h-full object-cover" />
                  </div>
                </div>

                {/* Result */}
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-black uppercase tracking-widest text-purple-400">AI Result</span>
                    {editedImage && (
                      <button onClick={handleDownload} className="text-[10px] font-bold text-blue-400 hover:text-blue-300 flex items-center gap-1">
                        <Download size={10} /> Download
                      </button>
                    )}
                  </div>
                  <div className="aspect-square rounded-3xl overflow-hidden border border-purple-500/30 bg-black shadow-2xl relative group">
                    {editedImage ? (
                      <img src={editedImage} alt="Edited" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center bg-[#111] text-gray-600">
                        {isProcessing ? (
                          <div className="flex flex-col items-center gap-4">
                            <Loader2 size={40} className="animate-spin text-purple-500" />
                            <p className="text-xs font-bold text-gray-400 animate-pulse">Gemini is editing...</p>
                          </div>
                        ) : (
                          <>
                            <ImageIcon size={48} className="opacity-20 mb-4" />
                            <p className="text-xs font-medium text-center px-10">Select a template and click Generate to see the magic.</p>
                          </>
                        )}
                      </div>
                    )}
                    
                    {editedImage && !isProcessing && (
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                         <button 
                          onClick={handleDownload}
                          className="bg-white text-black px-6 py-2 rounded-full font-bold flex items-center gap-2 shadow-xl transform translate-y-4 group-hover:translate-y-0 transition-transform"
                         >
                           <Download size={18} /> Save Image
                         </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {error && (
                <div className="bg-red-900/20 border border-red-500/50 p-4 rounded-2xl text-red-400 text-sm flex items-center gap-3">
                  <X size={18} />
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Template Selector */}
        <div className="w-full lg:w-[400px] bg-[#161616] border-l border-gray-800 flex flex-col z-20 shadow-2xl">
          <div className="p-6 border-b border-gray-800">
            <h3 className="text-xs font-black uppercase tracking-widest text-gray-500 mb-4">Select Template</h3>
            <div className="grid grid-cols-2 gap-3">
              {IMAGE_EDIT_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  onClick={() => setSelectedTemplate(template)}
                  className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 transition-all group ${
                    selectedTemplate?.id === template.id 
                      ? 'border-purple-500 ring-2 ring-purple-500/20' 
                      : 'border-gray-800 hover:border-gray-600'
                  }`}
                >
                  <img 
                    src={template.previewUrl} 
                    alt={template.name} 
                    className="w-full h-full object-cover opacity-60 group-hover:opacity-80 transition-opacity" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent flex flex-col justify-end p-3">
                    <p className="text-[10px] font-black uppercase tracking-wider leading-tight">{template.name}</p>
                  </div>
                  {selectedTemplate?.id === template.id && (
                    <div className="absolute top-2 right-2 w-5 h-5 bg-purple-500 rounded-full flex items-center justify-center shadow-lg">
                      <Check size={12} className="text-white" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 p-6 space-y-6 overflow-y-auto">
            {selectedTemplate ? (
              <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2">
                <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-2xl">
                  <h4 className="text-sm font-bold text-purple-400 mb-1">{selectedTemplate.name}</h4>
                  <p className="text-xs text-gray-400 leading-relaxed">{selectedTemplate.description}</p>
                </div>
                
                <div className="space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-gray-600">AI Prompt Strategy</p>
                  <div className="p-3 bg-gray-900 rounded-xl text-[10px] text-gray-500 italic leading-relaxed border border-gray-800">
                    "{selectedTemplate.prompt.substring(0, 120)}..."
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center text-gray-600 px-6">
                <Wand2 size={40} className="mb-4 opacity-20" />
                <p className="text-xs font-medium">Choose a template from above to see how AI will transform your image.</p>
              </div>
            )}
          </div>

          <div className="p-6 bg-[#1a1a1a] border-t border-gray-800">
            <button
              disabled={!sourceImage || !selectedTemplate || isProcessing}
              onClick={handleGenerate}
              className={`w-full py-4 rounded-2xl font-black text-lg flex items-center justify-center gap-3 transition-all shadow-xl ${
                !sourceImage || !selectedTemplate || isProcessing
                  ? 'bg-gray-800 text-gray-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-purple-600 to-blue-600 text-white hover:from-purple-500 hover:to-blue-500 active:scale-95'
              }`}
            >
              {isProcessing ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Processing...
                </>
              ) : (
                <>
                  <Sparkles size={20} className="text-yellow-400" />
                  Generate Magic
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ImageTemplateEditor;
