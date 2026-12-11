interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}

/** 켜고 끄는 스위치. 체크칸으로 바꾸지 않는다(프로토타입의 .switch) */
export default function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="bj-switch-hit"
      onClick={() => onChange(!checked)}
    >
      <span className="bj-switch" aria-checked={checked} />
    </button>
  )
}
