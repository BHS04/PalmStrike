# Multiplayer combat physics

PalmStrike has two authoritative simulation implementations: the local Node server in `server.ts` and the room Durable Object in `cloudflare/worker.js`. Keep movement, knockback, collision correction, and ring constraints behaviorally aligned.

## Movement

Input is represented by horizontal and forward components. Preserve analog input magnitude below one, but normalize vectors whose magnitude exceeds one:

```text
m = sqrt(inputX² + inputZ²)
if m > 1:
  inputX /= m
  inputZ /= m
```

This caps diagonal movement at the same maximum speed as straight movement without removing analog sensitivity.

## Knockback

A hit supplies an impulse-like starting velocity in the direction from attacker to target. The current decay constant is `λ = 9 s⁻¹`. For a desired travel distance `d`, initialize velocity magnitude to `d × λ`.

Velocity decays exponentially:

```text
decay = exp(-λ × dt)
travel = (1 - decay) / λ
position += velocity × travel
velocity *= decay
```

This is the analytic integral for one tick, rather than Euler position integration. In the absence of ring constraints and collisions, the total slide distance is `initialVelocity / λ`, independent of the tick interval. Advancing knockback after all attacks for the tick also avoids a one-tick start advantage based on fighter iteration order.

KO'd fighters discard knockback velocity. A new fight/reset also clears it.

## Boundaries and overlap

The arena is a circle centered at the world origin with radius `5.6`. Clamp after movement, after knockback, and again after overlap separation because collision correction can otherwise move fighters outside the ring. If two fighters occupy the exact same point, use a deterministic fallback separation direction to avoid division by zero.

Older Durable Object room snapshots predate velocity fields. The Worker restore path defaults missing or invalid `vx` and `vz` values to zero before simulation resumes.

## Presentation

The server's yaw remains authoritative. The client interpolates local and remote presentation yaw along the shortest angular path, using the same frame damping as position smoothing. This changes only the visual interpolation; it does not modify the authoritative fighter orientation.

The presentation interpolation uses the signed shortest difference between the current angle and the authoritative target angle, then advances by the existing frame damping factor. The interpolation should cross the ±π boundary without traversing nearly a full revolution.

## Manual gameplay checks still required

- Compare straight and diagonal movement at the same input magnitude.
- Hit a target with normal and special attacks at different Worker tick intervals and compare visible slide distance.
- Knock a fighter toward each ring edge and confirm they stay inside without snapping back.
- Force two fighters to the same position and confirm they separate.
- Rapidly change the nearest opponent and check local and remote rotation across the ±π boundary.
- Repeat in 1v1, 4v4 and Battle Royale.

Automated type-check, Worker syntax validation, build, bundle-budget and server smoke checks do not replace these live gameplay checks.
