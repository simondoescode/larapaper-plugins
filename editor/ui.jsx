import { FormControl, InputLabel, NativeSelect, SvgIcon } from '@mui/material';

export function Picker({ label, id, value, onChange, options, disabled = false }) {
    return <FormControl variant="standard" size="small" className="picker" disabled={disabled}>
        <InputLabel htmlFor={id} shrink>{label}</InputLabel>
        <NativeSelect value={value} onChange={event => onChange(event.target.value)} inputProps={{ id }}>
            {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </NativeSelect>
    </FormControl>;
}

export function PanelIcon(props) {
    return <SvgIcon {...props} viewBox="0 0 24 24">
        <path d="M4 5h16v14H4zM9 5v14" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinejoin="round" />
    </SvgIcon>;
}

export function ThemeIcon({ dark }) {
    return <SvgIcon viewBox="0 0 24 24">
        {dark
            ? <path d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.4-6.4L17 7M7 17l-1.4 1.4m12.8 0L17 17M7 7 5.6 5.6M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
                fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            : <path d="M20.5 15a8.6 8.6 0 0 1-11.4-11A8.8 8.8 0 1 0 20.5 15Z"
                fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />}
    </SvgIcon>;
}

export function Divider({ share, setShare }) {
    function resize(value) {
        setShare(Math.min(65, Math.max(30, Math.round(value))));
    }

    return <div className="workspace-divider" role="separator" tabIndex={0} aria-label="Code pane width"
        aria-orientation="vertical" aria-controls="source-pane" aria-valuemin={30} aria-valuemax={65} aria-valuenow={share}
        onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
            const element = event.currentTarget;
            if (!element.hasPointerCapture(event.pointerId)) return;
            const bounds = element.parentElement.getBoundingClientRect();
            resize((event.clientX - bounds.left - element.offsetWidth / 2) * 100 / (bounds.width - element.offsetWidth));
        }}
        onKeyDown={event => {
            const positions = { ArrowLeft: share - 5, ArrowRight: share + 5, Home: 30, End: 65 };
            if (!(event.key in positions)) return;
            event.preventDefault();
            resize(positions[event.key]);
        }} />;
}
