import { useState, type KeyboardEvent } from 'react';
import { transliterateTextToHindi } from '../utils/transliterate';
import { useToast } from '../context/ToastContext';

interface TransliterateInputProps {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  className?: string;
}

export function TransliterateInput({
  id,
  name,
  value,
  onChange,
  placeholder,
  required,
  disabled,
  error,
  className = '',
}: TransliterateInputProps) {
  const [converting, setConverting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ text: string; isError: boolean } | null>(null);
  const [flashSuccess, setFlashSuccess] = useState(false);
  const toast = useToast();

  const handleConvert = async () => {
    const trimmed = value.trim();
    if (!trimmed) {
      toast.warning('Please enter some text first');
      return;
    }
    if (!/[a-zA-Z]/.test(trimmed)) {
      toast.info('Text already appears to be in Hindi/Devanagari script');
      return;
    }

    setConverting(true);
    setStatusMsg(null);
    try {
      const converted = await transliterateTextToHindi(trimmed);
      onChange(converted);
      setFlashSuccess(true);
      setStatusMsg({ text: 'Converted to Hindi', isError: false });
      window.setTimeout(() => setFlashSuccess(false), 1800);
      window.setTimeout(() => setStatusMsg(null), 3500);
    } catch {
      setStatusMsg({ text: 'Transliteration failed. Please try again.', isError: true });
    } finally {
      setConverting(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      void handleConvert();
    }
  };

  return (
    <div>
      <div className="input-group transliterate-wrapper">
        <input
          type="text"
          id={id}
          name={name}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          className={`form-control ${error ? 'is-invalid' : ''} ${flashSuccess ? 'is-valid' : ''} ${className}`}
          aria-describedby={error ? `${id}_error` : undefined}
        />
        <button
          type="button"
          className="btn btn-outline-secondary transliterate-btn"
          onClick={() => void handleConvert()}
          disabled={disabled || converting}
          title="Convert English text to Hindi (Ctrl+Enter)"
        >
          {converting ? '⏳ Converting...' : '🔤 Convert to Hindi'}
        </button>
      </div>
      {statusMsg && (
        <div
          className={`small mt-1 ${statusMsg.isError ? 'text-danger' : 'text-success'}`}
        >
          {statusMsg.text}
        </div>
      )}
      {error && (
        <div id={`${id}_error`} className="text-danger small mt-1">
          {error}
        </div>
      )}
    </div>
  );
}
