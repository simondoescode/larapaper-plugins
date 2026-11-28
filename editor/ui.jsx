import { FormControl, InputLabel, MenuItem, Select } from '@mui/material';

export function Picker({ label, id, value, onChange, options, sx }) {
    const labelId = id + '-label';
    return <FormControl size="small" sx={sx}>
        <InputLabel id={labelId}>{label}</InputLabel>
        <Select id={id} labelId={labelId} label={label} value={value} onChange={event => onChange(event.target.value)}>
            {options.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
        </Select>
    </FormControl>;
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
