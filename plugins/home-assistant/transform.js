async function run(input) {
  const fields = input?.trmnl?.plugin_settings?.custom_fields_values ?? {};
  const baseUrl = fields.home_assistant_url?.trim().replace(/\/+$/, "");
  const token = fields.home_assistant_token?.trim();
  const lines = (fields.home_assistant_entities ?? "")
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  if (!baseUrl || !/^https?:\/\/(?:[a-z0-9.-]+|\[[\da-f:]+\])(?::\d+)?$/i.test(baseUrl)) {
    throw new Error("Enter the Home Assistant address with http:// or https:// and its port if needed.");
  }

  if (!token) {
    throw new Error("Set the Home Assistant access token in the recipe settings.");
  }

  if (lines.length === 0) {
    throw new Error("Enter at least one Home Assistant entity ID, one per line.");
  }

  const entities = lines.map(line => {
    const [id, label] = line.split("|", 2).map(part => part.trim());
    if (!/^[a-z0-9_]+\.[a-z0-9_]+$/.test(id)) {
      throw new Error("Invalid Home Assistant entity ID: " + id);
    }

    return { id, label };
  });

  const headers = { Authorization: "Bearer " + token, Accept: "application/json" };
  const response = await fetch(baseUrl + "/api/states", { headers });
  if (!response.ok) {
    throw new Error("Home Assistant HTTP " + response.status + " while fetching entity states.");
  }

  const states = await response.json();
  if (!Array.isArray(states)) {
    throw new Error("Home Assistant did not return an entity state list.");
  }

  const statesById = new Map(states.map(entry => [entry.entity_id, entry]));
  const sensors = entities.map(({ id, label }) => {
    const { state, attributes } = statesById.get(id) ?? {};
    const name = label || attributes?.friendly_name || id;
    if (typeof state !== "string" || !state || state === "unknown" || state === "unavailable") {
      return { label: name, value: null };
    }

    const unit = attributes?.unit_of_measurement;
    const value = unit === "%" ? state + "%" : unit ? state + " " + unit : state;
    return { label: name, value };
  });

  return { sensors };
}
