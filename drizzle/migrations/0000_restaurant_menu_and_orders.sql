CREATE TYPE public.app_role AS ENUM ('owner');
CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE(user_id, role));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY read_own_role ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=_user_id AND role=_role) $$;
REVOKE ALL ON FUNCTION public.has_role(uuid,public.app_role) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.has_role(uuid,public.app_role) TO authenticated,service_role;
CREATE FUNCTION public.claim_restaurant_owner() RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
IF NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND lower(email)='npniranjan2001@gmail.com' AND email_confirmed_at IS NOT NULL) THEN RETURN false; END IF;
INSERT INTO public.user_roles(user_id,role) VALUES(auth.uid(),'owner') ON CONFLICT DO NOTHING; RETURN true; END $$;
REVOKE ALL ON FUNCTION public.claim_restaurant_owner() FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.claim_restaurant_owner() TO authenticated;
CREATE TABLE public.menu_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name_en text NOT NULL CHECK(length(name_en) BETWEEN 1 AND 120), name_hi text NOT NULL DEFAULT '', name_or text NOT NULL DEFAULT '', description_en text NOT NULL DEFAULT '', description_hi text NOT NULL DEFAULT '', description_or text NOT NULL DEFAULT '', price_paise integer NOT NULL CHECK(price_paise BETWEEN 1 AND 1000000), category text NOT NULL CHECK(category IN ('seafood','odia','vegetarian','drinks')), image_key text NOT NULL DEFAULT 'thali' CHECK(image_key IN ('fish','prawn','thali')), vegetarian boolean NOT NULL DEFAULT false, available boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX menu_items_available_created_idx ON public.menu_items(available,created_at,id);
GRANT SELECT ON public.menu_items TO anon; GRANT SELECT,INSERT,UPDATE,DELETE ON public.menu_items TO authenticated; GRANT ALL ON public.menu_items TO service_role;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY public_menu ON public.menu_items FOR SELECT TO anon USING(available);
CREATE POLICY authenticated_menu ON public.menu_items FOR SELECT TO authenticated USING(available OR (select public.has_role((select auth.uid()),'owner')));
CREATE POLICY owner_add_menu ON public.menu_items FOR INSERT TO authenticated WITH CHECK((select public.has_role((select auth.uid()),'owner')));
CREATE POLICY owner_update_menu ON public.menu_items FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'owner'))) WITH CHECK((select public.has_role((select auth.uid()),'owner')));
CREATE POLICY owner_delete_menu ON public.menu_items FOR DELETE TO authenticated USING((select public.has_role((select auth.uid()),'owner')));
CREATE TABLE public.orders (id uuid PRIMARY KEY, order_code text NOT NULL UNIQUE, table_number integer NOT NULL CHECK(table_number BETWEEN 1 AND 999), customer_name text NOT NULL DEFAULT '' CHECK(length(customer_name)<=80), notes text NOT NULL DEFAULT '' CHECK(length(notes)<=500), items jsonb NOT NULL, total_paise integer NOT NULL CHECK(total_paise>0), status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','preparing','ready','served','cancelled')), created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX orders_created_idx ON public.orders(created_at DESC,id);
GRANT SELECT,UPDATE ON public.orders TO authenticated; GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY owner_read_orders ON public.orders FOR SELECT TO authenticated USING((select public.has_role((select auth.uid()),'owner')));
CREATE POLICY owner_update_orders ON public.orders FOR UPDATE TO authenticated USING((select public.has_role((select auth.uid()),'owner'))) WITH CHECK((select public.has_role((select auth.uid()),'owner')));
CREATE FUNCTION public.place_restaurant_order(_id uuid,_table integer,_name text,_notes text,_items jsonb,_expected_total integer) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r record; m public.menu_items%ROWTYPE; total integer:=0; snapshots jsonb:='[]'::jsonb; code text; existing public.orders%ROWTYPE; BEGIN
IF _table IS NULL OR _table NOT BETWEEN 1 AND 999 OR _name IS NULL OR length(_name)>80 OR _notes IS NULL OR length(_notes)>500 OR _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) NOT BETWEEN 1 AND 30 OR _id IS NULL THEN RAISE EXCEPTION 'Invalid order details'; END IF;
PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
SELECT * INTO existing FROM public.orders WHERE id=_id;
IF FOUND THEN
IF existing.table_number<>_table OR existing.customer_name<>_name OR existing.notes<>_notes OR existing.total_paise<>_expected_total OR jsonb_array_length(existing.items)<>jsonb_array_length(_items) OR EXISTS(SELECT 1 FROM jsonb_array_elements(_items) i WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(existing.items) e WHERE e->>'id'=i->>'id' AND e->>'quantity'=i->>'quantity')) THEN RAISE EXCEPTION 'Order reference already used'; END IF;
RETURN existing.order_code; END IF;
IF (SELECT count(DISTINCT x->>'id') FROM jsonb_array_elements(_items) x)<>jsonb_array_length(_items) THEN RAISE EXCEPTION 'Duplicate menu item'; END IF;
FOR r IN SELECT * FROM jsonb_to_recordset(_items) AS x(id uuid,quantity integer) ORDER BY id LOOP
IF r.quantity IS NULL OR r.quantity NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Invalid quantity'; END IF;
SELECT * INTO m FROM public.menu_items WHERE id=r.id AND available FOR SHARE;
IF NOT FOUND THEN RAISE EXCEPTION 'An item is no longer available. Refresh your menu.'; END IF;
total:=total+m.price_paise*r.quantity;
snapshots:=snapshots||jsonb_build_array(jsonb_build_object('id',m.id,'name',m.name_en,'quantity',r.quantity,'price_paise',m.price_paise)); END LOOP;
IF total IS DISTINCT FROM _expected_total THEN RAISE EXCEPTION 'Menu prices changed. Refresh your menu.'; END IF;
code:='MAA-'||upper(replace(_id::text,'-',''));
INSERT INTO public.orders(id,order_code,table_number,customer_name,notes,items,total_paise) VALUES(_id,code,_table,_name,_notes,snapshots,total); RETURN code; END $$;
REVOKE ALL ON FUNCTION public.place_restaurant_order(uuid,integer,text,text,jsonb,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_restaurant_order(uuid,integer,text,text,jsonb,integer) TO anon,authenticated;