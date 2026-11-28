CREATE INDEX "analytics_bot_visits_ts_only_idx" ON "analytics_bot_visits" USING btree ("ts");--> statement-breakpoint
CREATE INDEX "analytics_channel_daily_date_idx" ON "analytics_channel_daily" USING btree ("date");--> statement-breakpoint
CREATE INDEX "analytics_sc_daily_date_idx" ON "analytics_sc_daily" USING btree ("date");--> statement-breakpoint
CREATE INDEX "analytics_sc_pages_date_idx" ON "analytics_sc_pages" USING btree ("date");--> statement-breakpoint
CREATE INDEX "analytics_sc_queries_date_idx" ON "analytics_sc_queries" USING btree ("date");--> statement-breakpoint
CREATE INDEX "analytics_traffic_daily_date_idx" ON "analytics_traffic_daily" USING btree ("date");--> statement-breakpoint
CREATE INDEX "analytics_traffic_rows_date_idx" ON "analytics_traffic_rows" USING btree ("date");