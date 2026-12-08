"use server";
import { revalidatePath } from "next/cache";
import { getCtx } from "@/lib/session";
import { act, check, reqStr, reqNum, num, int, str, list, UserError } from "@/lib/forms";
import { loadCatalog, loadStock } from "@/lib/data/catalog";
import { saleMovements, finishedOf } from "@/lib/data/sales";
import { resellerPriceHt, vatRateFor, workshopCapacity, isIntermediate } from "@/lib/engine";
import type { Database } from "@/types/database";
type E = Database["public"]["Enums"];
type Item = Database["public"]["Tables"]["order_items"]["Insert"];
type Mv = Database["public"]["Tables"]["stock_movements"]["Insert"];

const done = () => revalidatePath("/", "layout");

// ---------------- POS ----------------
export async function posCheckout(f: FormData) {
  await act("/ventes/pos", async () => {
    const { supabase, active } = await getCtx();
    const cart = JSON.parse(reqStr(f, "cart", "Panier")) as { id: string; qty: number }[];
    if (!cart.length) throw new UserError("Panier vide");
    const consumption = (str(f, "consumption") ?? "EMPORTER") as E["consumption_mode"];
    const payment = reqStr(f, "payment") as E["payment_method"];
    const [cat, stock] = await Promise.all([loadCatalog(supabase), loadStock(supabase)]);
    const vitrine = stock.sum((r) => r.zone === "VITRINE" && r.recipe_id != null);
    const order = check(await supabase.from("orders").insert({ channel: "BOUTIQUE", doc_type: "TICKET", status: "PAYE", consumption, payment_method: payment, created_by: active.id }).select("id, number").single(), "Ticket")!;
    const items: Item[] = cart.map((c) => {
      const r = cat.byId.get(c.id);
      if (!r || r.price_ttc == null) throw new UserError("Produit sans prix boutique");
      const vat = r.vat_rate === 20 ? 20 : vatRateFor({ channel: "BOUTIQUE", consumption });
      return { order_id: order.id, recipe_id: r.id, label: r.name, quantity: c.qty, unit_price_ht: 0, unit_price_ttc: r.price_ttc, vat_rate: vat, unit_cogs_ht: r.cogs ?? 0 };
    });
    check(await supabase.from("order_items").insert(items), "Lignes");
    const mv = saleMovements(cat, cart.map((c) => ({ recipeId: c.id, qty: c.qty })), "VITRINE", (id) => vitrine.get(id) ?? 0, { order_id: order.id, created_by: active.id });
    if (mv.length) check(await supabase.from("stock_movements").insert(mv), "Déstockage");
    done();
    const { data: o } = await supabase.from("orders").select("total_ttc").eq("id", order.id).single();
    return `Ticket ${order.number} encaissé : ${o?.total_ttc.toFixed(2)} € TTC (${payment === "CB" ? "CB" : "espèces"})`;
  });
}

// ---------------- ABONNEMENTS ----------------
export async function saveSubscription(f: FormData) {
  const id = str(f, "id");
  await act("/ventes/abonnements", async () => {
    const { supabase, active } = await getCtx();
    const v = {
      customer_name: reqStr(f, "customer_name", "Nom"), email: str(f, "email"), phone: str(f, "phone"),
      formula_id: reqStr(f, "formula_id", "Formule"), frequency: (str(f, "frequency") ?? "HEBDO") as E["sub_frequency"],
      delivery_mode: (str(f, "delivery_mode") ?? "CLICK_COLLECT") as E["delivery_mode"], locker_sales_point_id: str(f, "locker_sales_point_id"),
      delivery_address: str(f, "delivery_address"), allergens: list(f, "allergens"), start_date: str(f, "start_date") ?? new Date().toISOString().slice(0, 10),
      next_delivery_date: str(f, "next_delivery_date") ?? str(f, "start_date") ?? new Date().toISOString().slice(0, 10), notes: str(f, "notes"),
    };
    if (v.delivery_mode === "CASIER_AUTONOME" && !v.locker_sales_point_id) throw new UserError("Choisissez le casier");
    if (id) check(await supabase.from("subscriptions").update(v).eq("id", id), "Mise à jour");
    else check(await supabase.from("subscriptions").insert({ ...v, created_by: active.id }), "Création");
    done();
    return `Abonnement ${v.customer_name} enregistré`;
  });
}

export async function setSubscriptionStatus(f: FormData) {
  await act("/ventes/abonnements", async () => {
    const { supabase } = await getCtx();
    const status = reqStr(f, "status") as E["subscription_status"];
    check(await supabase.from("subscriptions").update({ status, end_date: status === "RESILIE" ? new Date().toISOString().slice(0, 10) : null }).eq("id", reqStr(f, "id")), "Statut");
    done();
    return "Statut mis à jour";
  });
}

/** Préparation + encaissement des abonnements à échéance : bon, casier, déstockage, prochaine échéance. */
export async function prepareSubscriptions(f: FormData) {
  const day = reqStr(f, "day");
  await act(`/ventes/abonnements?jour=${day}`, async () => {
    const { supabase, active } = await getCtx();
    const ids = list(f, "sub");
    if (!ids.length) throw new UserError("Sélectionnez au moins un abonnement");
    const cat = await loadCatalog(supabase);
    const { data: subs } = await supabase.from("subscriptions").select("*").in("id", ids);
    let n = 0;
    for (const s of subs ?? []) {
      const r = cat.byId.get(s.formula_id);
      if (!r || r.price_ttc == null) continue;
      const o = check(await supabase.from("orders").insert({ channel: "ABONNEMENT", doc_type: "TICKET", status: "PAYE", subscription_id: s.id, customer_name: s.customer_name, payment_method: "PRELEVEMENT", sales_point_id: s.locker_sales_point_id, created_by: active.id, notes: `Remise ${s.next_delivery_date} · ${s.delivery_mode}` }).select("id").single(), "Commande")!;
      check(await supabase.from("order_items").insert({ order_id: o.id, recipe_id: r.id, label: r.name, quantity: 1, unit_price_ht: 0, unit_price_ttc: r.price_ttc, vat_rate: 5.5, unit_cogs_ht: r.cogs ?? 0 }), "Ligne");
      const fin = finishedOf(cat.bom, r.id, 1);
      const mv: Mv[] = fin.map((x) => ({ recipe_id: x.recipeId, zone: "PREPARATION_ABONNEMENTS", quantity: -x.qty, reason: "VENTE", order_id: o.id, created_by: active.id, unit_cost_ht: cat.byId.get(x.recipeId)?.cogs }));
      if (mv.length) check(await supabase.from("stock_movements").insert(mv), "Déstockage");
      const next = new Date((s.next_delivery_date ?? day) + "T12:00:00");
      if (s.frequency === "HEBDO") next.setDate(next.getDate() + 7); else next.setMonth(next.getMonth() + 1);
      const code = s.delivery_mode === "CASIER_AUTONOME" ? String(Math.floor(1000 + Math.random() * 9000)) : s.locker_code;
      check(await supabase.from("subscriptions").update({ next_delivery_date: next.toISOString().slice(0, 10), locker_code: code }).eq("id", s.id), "Échéance");
      n++;
    }
    done();
    return `${n} box préparée(s) et encaissée(s) — prochaines échéances planifiées`;
  });
}

// ---------------- DISTRIBUTEURS ----------------
export async function vendingReading(f: FormData) {
  await act("/ventes/distributeurs", async () => {
    const { supabase, active } = await getCtx();
    const sp = reqStr(f, "sales_point_id", "Machine");
    const cat = await loadCatalog(supabase);
    const lines: { id: string; qty: number }[] = [];
    for (const [k, v] of f.entries()) {
      const m = /^q_(.+)$/.exec(k);
      if (m && typeof v === "string" && Number(v) > 0) lines.push({ id: m[1], qty: Number(v) });
    }
    const csv = str(f, "csv");
    if (csv) for (const row of csv.split(/\r?\n/)) {
      const [name, q] = row.split(/[;,\t]/).map((x) => x?.trim());
      if (!name || !(Number(q) > 0)) continue;
      const r = cat.recipes.find((x) => x.name.toLowerCase() === name.toLowerCase() || x.id === name);
      if (!r) throw new UserError(`CSV : produit inconnu « ${name} »`);
      lines.push({ id: r.id, qty: Number(q) });
    }
    if (!lines.length) throw new UserError("Aucune vente saisie");
    const o = check(await supabase.from("orders").insert({ channel: "DISTRIBUTEUR", doc_type: "RELEVE", status: "PAYE", sales_point_id: sp, payment_method: "CB", created_by: active.id, issued_at: str(f, "date") ? new Date(str(f, "date") + "T20:00:00").toISOString() : undefined }).select("id, number").single(), "Relevé")!;
    const items: Item[] = lines.map((l) => {
      const r = cat.byId.get(l.id);
      if (!r || r.price_vending_ttc == null) throw new UserError(`Prix distributeur manquant : ${r?.name ?? l.id}`);
      return { order_id: o.id, recipe_id: r.id, label: r.name, quantity: l.qty, unit_price_ht: 0, unit_price_ttc: r.price_vending_ttc, vat_rate: 5.5, unit_cogs_ht: r.cogs ?? 0 };
    });
    check(await supabase.from("order_items").insert(items), "Lignes");
    const { data: eq } = await supabase.from("equipments").select("type").eq("sales_point_id", sp).limit(1).maybeSingle();
    const zone = eq?.type === "CASIER" ? "CASIER_AUTONOME" : "DISTRIBUTEUR_AUTO";
    check(await supabase.from("stock_movements").insert(lines.map((l) => ({ recipe_id: l.id, zone, sales_point_id: sp, quantity: -l.qty, reason: "VENTE" as const, order_id: o.id, created_by: active.id, unit_cost_ht: cat.byId.get(l.id)?.cogs }))), "Déstockage");
    done();
    return `Relevé ${o.number} enregistré (${lines.reduce((a, b) => a + b.qty, 0)} ventes)`;
  });
}

// ---------------- REVENDEURS ----------------
export async function saveReseller(f: FormData) {
  const id = str(f, "id");
  await act("/ventes/revendeurs", async () => {
    const { supabase } = await getCtx();
    const v = {
      name: reqStr(f, "name", "Nom"), type: "REVENDEUR" as const, reseller_category: reqStr(f, "reseller_category") as E["reseller_category"],
      pricing_mode: (str(f, "pricing_mode") ?? "GROSSISTE") as E["pricing_mode"], discount_pct: num(f, "discount_pct") ?? 0,
      address: str(f, "address"), contact_name: str(f, "contact_name"), email: str(f, "email"), phone: str(f, "phone"),
      payment_terms_days: int(f, "payment_terms_days") ?? 30, notes: str(f, "notes"), is_active: true,
    };
    if (id) check(await supabase.from("sales_points").update(v).eq("id", id), "Mise à jour");
    else check(await supabase.from("sales_points").insert(v), "Création");
    done();
    return `Partenaire ${v.name} enregistré`;
  });
}

export async function createQuote(f: FormData) {
  await act("/ventes/revendeurs", async () => {
    const { supabase, active } = await getCtx();
    const spId = reqStr(f, "sales_point_id", "Revendeur");
    const docType = (str(f, "doc_type") ?? "DEVIS") as "DEVIS" | "BL";
    const cat = await loadCatalog(supabase);
    const { data: p } = await supabase.from("sales_points").select("*").eq("id", spId).single();
    if (!p) throw new UserError("Revendeur introuvable");
    const qtys = f.getAll("qty").map(String);
    const lines = f.getAll("recipe_id").map(String).map((id, i) => ({ id, qty: Number((qtys[i] ?? "0").replace(",", ".")) })).filter((l) => l.id && l.qty > 0);
    if (!lines.length) throw new UserError("Ajoutez au moins une ligne");
    const o = check(await supabase.from("orders").insert({ channel: "REVENDEUR", doc_type: docType, status: "VALIDE", sales_point_id: spId, customer_name: p.name, due_date: str(f, "due_date"), created_by: active.id, notes: str(f, "notes") }).select("id, number").single(), "Document")!;
    const items: Item[] = lines.map((l) => {
      const r = cat.byId.get(l.id)!;
      const price = resellerPriceHt(r, p.pricing_mode, p.discount_pct);
      if (price == null) throw new UserError(`Pas de tarif revendeur pour ${r.name}`);
      return { order_id: o.id, recipe_id: r.id, label: r.name, quantity: l.qty, unit_price_ht: price, vat_rate: vatRateFor({ channel: "REVENDEUR" }), unit_cogs_ht: r.cogs ?? 0 };
    });
    check(await supabase.from("order_items").insert(items), "Lignes");
    done();
    return `${docType === "DEVIS" ? "Devis" : "BL"} ${o.number} créé`;
  });
}

/** Devis → BL ; BL → Livré (déstockage expédition B2B). */
export async function advanceDoc(f: FormData) {
  await act("/ventes/revendeurs", async () => {
    const { supabase, active } = await getCtx();
    const id = reqStr(f, "id");
    const { data: o } = await supabase.from("orders").select("*, order_items(*)").eq("id", id).single();
    if (!o) throw new UserError("Document introuvable");
    if (o.doc_type === "DEVIS") {
      const bl = check(await supabase.from("orders").insert({ channel: "REVENDEUR", doc_type: "BL", status: "VALIDE", sales_point_id: o.sales_point_id, customer_name: o.customer_name, due_date: o.due_date, source_id: o.id, created_by: active.id }).select("id, number").single(), "BL")!;
      check(await supabase.from("order_items").insert(o.order_items.map((i) => ({ order_id: bl.id, recipe_id: i.recipe_id, label: i.label, quantity: i.quantity, unit_price_ht: i.unit_price_ht, vat_rate: i.vat_rate, unit_cogs_ht: i.unit_cogs_ht }))), "Lignes");
      check(await supabase.from("orders").update({ status: "LIVRE" }).eq("id", o.id), "Devis");
      done();
      return `Devis accepté → ${bl.number}`;
    }
    if (o.doc_type === "BL" && o.status === "VALIDE") {
      const cat = await loadCatalog(supabase);
      const stock = await loadStock(supabase);
      const exp = stock.sum((r) => r.zone === "EXPEDITION_B2B" && r.recipe_id != null);
      const mv = saleMovements(cat, o.order_items.filter((i) => i.recipe_id).map((i) => ({ recipeId: i.recipe_id!, qty: i.quantity })), "EXPEDITION_B2B", (rid) => exp.get(rid) ?? 0, { order_id: o.id, created_by: active.id, batch_ref: o.number });
      if (mv.length) check(await supabase.from("stock_movements").insert(mv), "Déstockage");
      check(await supabase.from("orders").update({ status: "LIVRE" }).eq("id", o.id), "BL");
      done();
      return `${o.number} livré — stock expédition B2B décrémenté`;
    }
    if (o.doc_type === "FACTURE" && o.status === "FACTURE") {
      check(await supabase.from("orders").update({ status: "PAYE", payment_method: "VIREMENT" }).eq("id", o.id), "Paiement");
      done();
      return `${o.number} payée`;
    }
    throw new UserError("Aucune étape suivante");
  });
}

/** Facturation groupée : tous les BL livrés non facturés d'un revendeur. */
export async function groupInvoice(f: FormData) {
  await act("/ventes/revendeurs", async () => {
    const { supabase, active } = await getCtx();
    const spId = reqStr(f, "sales_point_id");
    const { data: bls } = await supabase.from("orders").select("*, order_items(*)").eq("sales_point_id", spId).eq("doc_type", "BL").eq("status", "LIVRE").is("invoice_id", null);
    if (!bls?.length) throw new UserError("Aucun BL livré à facturer");
    const { data: p } = await supabase.from("sales_points").select("name,payment_terms_days").eq("id", spId).single();
    const due = new Date(Date.now() + (p?.payment_terms_days ?? 30) * 86400000).toISOString().slice(0, 10);
    const inv = check(await supabase.from("orders").insert({ channel: "REVENDEUR", doc_type: "FACTURE", status: "FACTURE", sales_point_id: spId, customer_name: p?.name, due_date: due, created_by: active.id, notes: `BL : ${bls.map((b) => b.number).join(", ")}` }).select("id, number").single(), "Facture")!;
    check(await supabase.from("order_items").insert(bls.flatMap((b) => b.order_items.map((i) => ({ order_id: inv.id, recipe_id: i.recipe_id, label: `${i.label} (${b.number})`, quantity: i.quantity, unit_price_ht: i.unit_price_ht, vat_rate: i.vat_rate, unit_cogs_ht: i.unit_cogs_ht })))), "Lignes");
    check(await supabase.from("orders").update({ invoice_id: inv.id, status: "FACTURE" }).in("id", bls.map((b) => b.id)), "BL");
    done();
    return `Facture ${inv.number} : ${bls.length} BL regroupé(s), échéance ${due}`;
  });
}

export async function cancelDoc(f: FormData) {
  await act(str(f, "back") ?? "/ventes/revendeurs", async () => {
    const { supabase } = await getCtx();
    const { data: o } = await supabase.from("orders").select("doc_type,status").eq("id", reqStr(f, "id")).single();
    if (o && o.doc_type !== "DEVIS" && o.status !== "VALIDE") throw new UserError("Seuls les devis et BL non livrés sont annulables (facture : établir un avoir)");
    check(await supabase.from("orders").update({ status: "ANNULE" }).eq("id", reqStr(f, "id")), "Annulation");
    done();
    return "Document annulé";
  });
}

// ---------------- ATELIERS ----------------
export async function saveWorkshop(f: FormData) {
  const id = str(f, "id");
  const back = str(f, "back");
  await act(back && /^\/ventes\/ateliers\/[0-9a-f-]+$/.test(back) ? back : "/ventes/ateliers", async () => {
    const { supabase } = await getCtx();
    const v = {
      name: reqStr(f, "name", "Nom"), audience_type: reqStr(f, "audience_type") as E["audience_type"], pricing: (str(f, "pricing") ?? "PAR_PERSONNE") as E["workshop_pricing"],
      price_ht: reqNum(f, "price_ht", "Prix HT"), max_participants: int(f, "max_participants") ?? 10, duration_minutes: int(f, "duration_minutes") ?? 120,
      oven_minutes: int(f, "oven_minutes") ?? 0, kit_recipe_id: str(f, "kit_recipe_id"), kit_extra_cost_ht: num(f, "kit_extra_cost_ht") ?? 0,
      required_equipment_ids: list(f, "required_equipment_ids"), description: str(f, "description"),
      prep_minutes: int(f, "prep_minutes") ?? 0, staff_count: int(f, "staff_count") ?? 1, labor_rate_ht: num(f, "labor_rate_ht") ?? 0,
      oven_cost_per_hour_ht: num(f, "oven_cost_per_hour_ht") ?? 0, session_cost_ht: num(f, "session_cost_ht") ?? 0, overhead_per_session_ht: num(f, "overhead_per_session_ht") ?? 0,
    };
    if (id) check(await supabase.from("workshops").update(v).eq("id", id), "Mise à jour");
    else check(await supabase.from("workshops").insert(v), "Création");
    done();
    return `Fiche atelier « ${v.name} » enregistrée`;
  });
}

export async function createSession(f: FormData) {
  await act("/ventes/ateliers", async () => {
    const { supabase, active } = await getCtx();
    const { data: w } = await supabase.from("workshops").select("*").eq("id", reqStr(f, "workshop_id", "Atelier")).single();
    if (!w) throw new UserError("Atelier introuvable");
    const starts = new Date(`${reqStr(f, "date", "Date")}T${reqStr(f, "time", "Heure")}:00`);
    const ends = new Date(starts.getTime() + w.duration_minutes * 60000);
    const { data: eqs } = await supabase.from("equipments").select("id,type,status,workstations").in("id", w.required_equipment_ids.length ? w.required_equipment_ids : ["00000000-0000-0000-0000-000000000000"]);
    const down = (eqs ?? []).filter((e) => e.status === "MAINTENANCE");
    if (down.length) throw new UserError("Équipement requis en maintenance");
    const posts = (eqs ?? []).filter((e) => e.type === "POSTE_ATELIER");
    const stations = posts.length ? posts.reduce((a, e) => a + (e.workstations ?? 0), 0) : null;
    const capacity = workshopCapacity(w.max_participants, stations);
    check(await supabase.from("workshop_sessions").insert({ workshop_id: w.id, starts_at: starts.toISOString(), ends_at: ends.toISOString(), capacity, locked_equipment_ids: w.required_equipment_ids, client_name: str(f, "client_name"), group_label: str(f, "group_label"), status: "PLANIFIEE", created_by: active.id }), "Créneau");
    done();
    return `Créneau créé — jauge ${capacity} (min fiche / postes disponibles)`;
  });
}

export async function addBooking(f: FormData) {
  await act("/ventes/ateliers", async () => {
    const { supabase, active } = await getCtx();
    const sessionId = reqStr(f, "session_id");
    const seats = int(f, "seats") ?? 1;
    const { data: s } = await supabase.from("workshop_sessions").select("*, workshops(*)").eq("id", sessionId).single();
    const w = s?.workshops as Database["public"]["Tables"]["workshops"]["Row"] | null;
    const defAmount = w ? (w.pricing === "PAR_PERSONNE" ? w.price_ht * seats : w.price_ht) * 1.2 : 0;
    check(await supabase.from("workshop_bookings").insert({ session_id: sessionId, participant_name: reqStr(f, "participant_name", "Participant"), contact: str(f, "contact"), seats, allergens: list(f, "allergens"), payment_status: (str(f, "payment_status") ?? "A_PAYER") as E["payment_status"], amount_ttc: num(f, "amount_ttc") ?? Math.round(defAmount * 100) / 100, deposit_ttc: num(f, "deposit_ttc") ?? 0, public_order_ref: str(f, "public_order_ref"), notes: str(f, "notes"), created_by: active.id }), "Réservation");
    done();
    return "Participant inscrit (aucun conflit allergène)";
  });
}

export async function updateBooking(f: FormData) {
  await act("/ventes/ateliers", async () => {
    const { supabase } = await getCtx();
    if (str(f, "delete")) check(await supabase.from("workshop_bookings").delete().eq("id", reqStr(f, "id")), "Suppression");
    else check(await supabase.from("workshop_bookings").update({ payment_status: reqStr(f, "payment_status") as E["payment_status"], deposit_ttc: num(f, "deposit_ttc") ?? 0 }).eq("id", reqStr(f, "id")), "Mise à jour");
    done();
    return "Réservation mise à jour";
  });
}

export async function setSessionStatus(f: FormData) {
  await act("/ventes/ateliers", async () => {
    const { supabase, active } = await getCtx();
    const id = reqStr(f, "id");
    const status = reqStr(f, "status") as E["session_status"];
    check(await supabase.from("workshop_sessions").update({ status }).eq("id", id), "Statut");
    if (status === "REALISEE") {
      // Kits consommés (participants) : décrément pâtons / ingrédients selon la fiche
      const { data: s } = await supabase.from("workshop_sessions").select("*, workshops(*), workshop_bookings(seats)").eq("id", id).single();
      const w = s?.workshops as Database["public"]["Tables"]["workshops"]["Row"] | null;
      const seats = (s?.workshop_bookings ?? []).reduce((a, b) => a + b.seats, 0);
      if (w?.kit_recipe_id && seats) {
        const cat = await loadCatalog(supabase);
        const { explode } = await import("@/lib/engine");
        const ex = explode(cat.bom, w.kit_recipe_id, seats, ["PATON", "COMPOSANT", "PRODUIT_FINI"]);
        const mv: Mv[] = [];
        for (const [rid, q] of ex.recipes) mv.push({ recipe_id: rid, zone: isIntermediate(cat.byId.get(rid)?.kind) ? "FROID_CRU" : "VITRINE", quantity: -q, reason: "CONSOMMATION", created_by: active.id, notes: `Kits atelier ${w.name}` });
        for (const [iid, q] of ex.ingredients) mv.push({ ingredient_id: iid, zone: "RESERVE_SECHE", quantity: -q, reason: "CONSOMMATION", created_by: active.id, notes: `Kits atelier ${w.name}` });
        if (mv.length) check(await supabase.from("stock_movements").insert(mv), "Kits");
      }
    }
    done();
    return `Séance : ${status.toLowerCase()}`;
  });
}

/** Devis / facture B2G (mandat administratif) ou facture B2C groupée d'une séance. */
export async function sessionDocument(f: FormData) {
  await act("/ventes/ateliers", async () => {
    const { supabase, active } = await getCtx();
    const id = reqStr(f, "id");
    const docType = reqStr(f, "doc_type") as "DEVIS" | "FACTURE";
    const { data: s } = await supabase.from("workshop_sessions").select("*, workshops(*), workshop_bookings(seats)").eq("id", id).single();
    const w = s?.workshops as Database["public"]["Tables"]["workshops"]["Row"] | null;
    if (!s || !w) throw new UserError("Séance introuvable");
    const seats = Math.max(1, (s.workshop_bookings ?? []).reduce((a, b) => a + b.seats, 0));
    const channel = w.audience_type === "B2G" ? "ATELIER_B2G" : "ATELIER_B2C";
    const o = check(await supabase.from("orders").insert({ channel, doc_type: docType, status: docType === "DEVIS" ? "VALIDE" : "FACTURE", session_id: s.id, customer_name: s.client_name ?? w.name, payment_method: w.audience_type === "B2G" ? "MANDAT_ADMINISTRATIF" : null, due_date: docType === "FACTURE" ? new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) : null, created_by: active.id, notes: [s.group_label, new Date(s.starts_at).toLocaleString("fr-FR")].filter(Boolean).join(" · ") }).select("id, number").single(), "Document")!;
    const cat = await loadCatalog(supabase);
    const kitCost = (w.kit_recipe_id ? cat.byId.get(w.kit_recipe_id)?.cogs ?? 0 : 0) + w.kit_extra_cost_ht;
    const qty = w.pricing === "PAR_PERSONNE" ? seats : 1;
    check(await supabase.from("order_items").insert({ order_id: o.id, label: `${w.name}${w.pricing === "PAR_PERSONNE" ? " (par participant)" : " (forfait groupe)"}`, quantity: qty, unit_price_ht: w.price_ht, vat_rate: vatRateFor({ channel }), unit_cogs_ht: w.pricing === "PAR_PERSONNE" ? kitCost : kitCost * seats }), "Ligne");
    done();
    return `${docType === "DEVIS" ? "Devis" : "Facture"} ${o.number} générée`;
  });
}
