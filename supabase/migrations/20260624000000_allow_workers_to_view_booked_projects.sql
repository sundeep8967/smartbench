-- Allow workers to view the projects they are booked for
CREATE POLICY "Workers can view booked projects" 
ON projects FOR SELECT 
USING (
  EXISTS (
    SELECT 1 FROM bookings
    WHERE bookings.project_id = projects.id
    AND bookings.worker_id = auth.uid()
    AND bookings.status IN ('Confirmed', 'Active')
  )
);
