import { useId, type TextareaHTMLAttributes } from 'react'

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> {
  label: string
  hint?: string
  value: string
  onChange: (next: string) => void
  maxLength: number
}

/** 글자 수를 세어 주는 여러 줄 입력칸 */
export default function TextArea({ label, hint, value, onChange, maxLength, ...rest }: TextAreaProps) {
  const id = useId()
  return (
    <div className="bj-field">
      <label className="bj-field-label" htmlFor={id}>
        {label}
        {hint ? <em>{hint}</em> : null}
      </label>
      <textarea
        {...rest}
        id={id}
        className="bj-textarea"
        value={value}
        maxLength={maxLength}
        aria-describedby={`${id}-count`}
        onChange={(event) => onChange(event.target.value)}
      />
      <div id={`${id}-count`} className="bj-counter">
        {value.length}/{maxLength}
      </div>
    </div>
  )
}
