export const version='1.0.0';
export const onboardingKey='larapaper-editor-onboarding-v1';
export const examples=[
    {key:'example-daily-brief',title:'Daily brief',description:'A responsive agenda with summary, shared styles and empty/busy fixture states.'},
    {key:'example-energy-dashboard',title:'Energy dashboard',description:'A static energy dashboard with a chart, nested JSON and a missing-data fixture.'},
];
export function availableExamples(catalog) {
    return examples.flatMap(example=>{
        const plugin=catalog.find(p=>p.key===example.key && p.states?.length);
        return plugin?[{...example,plugin}]:[];
    });
}
