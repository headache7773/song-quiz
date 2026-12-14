
const SUPABASE_URL = "https://klwnzslfsbyjcdaofjok.supabase.co";

const SUPABASE_KEY = "sb_publishable_VVjB8MjojoyPjDIg6qqo3A_Cb7Kgl4y";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

window.supabaseClient = supabaseClient;

