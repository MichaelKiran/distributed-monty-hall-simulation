(function () {
  const h = React.createElement;
  const { useEffect, useRef, useState } = React;

  function randomDoor(excluded) {
    const banned = excluded || [];
    const options = [0, 1, 2].filter(function (door) {
      return banned.indexOf(door) === -1;
    });
    return options[Math.floor(Math.random() * options.length)];
  }

  function createGame() {
    return {
      phase: "pick",
      prizeDoor: randomDoor([]),
      chosenDoor: null,
      revealedDoor: null,
      finalChoice: null,
      action: null,
      result: null,
      message: "Pick one of the three doors. The host will open one losing door after your first choice."
    };
  }

  function makeCarMesh() {
    const group = new THREE.Group();
    const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0xc43b2d, metalness: 0.25, roughness: 0.38 });
    const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xf5cd69, metalness: 0.6, roughness: 0.32 });
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x1d1d1d, roughness: 0.8 });
    const glassMaterial = new THREE.MeshStandardMaterial({ color: 0xb8e7ff, transparent: true, opacity: 0.75 });
    const lightMaterial = new THREE.MeshStandardMaterial({ color: 0xfff1b3, emissive: 0xffd86b, emissiveIntensity: 0.9 });
    const bumperMaterial = new THREE.MeshStandardMaterial({ color: 0xdcd6cf, metalness: 0.85, roughness: 0.22 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.7, 1.7), bodyMaterial);
    body.position.y = 0.55;
    group.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.45), bodyMaterial);
    roof.position.set(0.2, 1.05, 0);
    group.add(roof);

    const hoodTrim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 1.75), trimMaterial);
    hoodTrim.position.set(1.1, 0.92, 0);
    group.add(hoodTrim);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 1.38), glassMaterial);
    windshield.position.set(0.58, 1.04, 0);
    group.add(windshield);

    const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.32, 1.34), glassMaterial);
    rearGlass.position.set(-0.55, 1.0, 0);
    group.add(rearGlass);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.6), bumperMaterial);
    frontBumper.position.set(1.68, 0.45, 0);
    group.add(frontBumper);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 1.52), bumperMaterial);
    rearBumper.position.set(-1.68, 0.45, 0);
    group.add(rearBumper);

    const headlights = [
      [1.58, 0.68, 0.52],
      [1.58, 0.68, -0.52]
    ];
    headlights.forEach(function (pos) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 18), lightMaterial);
      light.position.set(pos[0], pos[1], pos[2]);
      group.add(light);
    });

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.9), bumperMaterial);
    grille.position.set(1.64, 0.5, 0);
    group.add(grille);

    const wheelGeometry = new THREE.CylinderGeometry(0.38, 0.38, 0.35, 24);
    [
      [1.1, 0.15, 0.92],
      [1.1, 0.15, -0.92],
      [-1.1, 0.15, 0.92],
      [-1.1, 0.15, -0.92]
    ].forEach(function (pos) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(pos[0], pos[1], pos[2]);
      group.add(wheel);
    });

    group.rotation.y = -0.9;
    group.scale.setScalar(1.35);
    return group;
  }

  function createDoorSet(index) {
    const root = new THREE.Group();
    root.position.x = (index - 1) * 5.4;

    const frameMaterial = new THREE.MeshStandardMaterial({ color: 0xd0a23b, metalness: 0.55, roughness: 0.35 });
    const doorMaterial = new THREE.MeshStandardMaterial({ color: 0x7f4a25, metalness: 0.12, roughness: 0.6 });
    const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x5c3119, roughness: 0.72 });
    const recessMaterial = new THREE.MeshStandardMaterial({ color: 0x0d1014, roughness: 0.92, metalness: 0.04 });

    const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.34, 5.15, 0.32), frameMaterial);
    frameLeft.position.set(-1.5, 2.62, 0);
    root.add(frameLeft);

    const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.34, 5.15, 0.32), frameMaterial);
    frameRight.position.set(1.5, 2.62, 0);
    root.add(frameRight);

    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.34, 0.32), frameMaterial);
    frameTop.position.set(0, 5.03, 0);
    root.add(frameTop);

    const frameBottom = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.24, 0.32), frameMaterial);
    frameBottom.position.set(0, 0.21, 0);
    root.add(frameBottom);

    const recessLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.36, 0.94), recessMaterial);
    recessLeft.position.set(-1.21, 2.55, -0.34);
    root.add(recessLeft);

    const recessRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.36, 0.94), recessMaterial);
    recessRight.position.set(1.21, 2.55, -0.34);
    root.add(recessRight);

    const recessTop = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.12, 0.94), recessMaterial);
    recessTop.position.set(0, 4.67, -0.34);
    root.add(recessTop);

    const hinge = new THREE.Group();
    hinge.position.set(-1.26, 2.55, 0.22);
    root.add(hinge);

    const door = new THREE.Mesh(new THREE.BoxGeometry(2.52, 4.42, 0.22), doorMaterial);
    door.position.set(1.26, 0, 0);
    hinge.add(door);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.82, 0.06), trimMaterial);
    doorTrim.position.set(1.26, 0.12, 0.15);
    hinge.add(doorTrim);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 20), frameMaterial);
    knob.position.set(2.18, 0.1, 0.18);
    hinge.add(knob);

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.18, 0.3, 36), frameMaterial);
    pedestal.position.set(0, 0.17, -1.1);
    root.add(pedestal);

    return {
      root: root,
      hinge: hinge,
      targetRotation: 0
    };
  }

  function SceneView(props) {
    const mountRef = useRef(null);
    const sceneRef = useRef(null);

    useEffect(function () {
      const mount = mountRef.current;
      if (!mount) return;

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0x1b0911, 16, 34);

      const camera = new THREE.PerspectiveCamera(42, mount.clientWidth / mount.clientHeight, 0.1, 100);
      camera.position.set(0, 5.2, 18.5);
      camera.lookAt(0, 2.8, -0.4);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      mount.appendChild(renderer.domElement);

      const ambient = new THREE.AmbientLight(0xd8cbb3, 0.52);
      scene.add(ambient);

      const leftLight = new THREE.SpotLight(0xff7d92, 3.4, 34, 0.28, 0.5, 1.2);
      leftLight.position.set(-10, 9, 8);
      leftLight.target.position.set(-4.5, 2.6, 0);
      scene.add(leftLight);
      scene.add(leftLight.target);

      const rightLight = new THREE.SpotLight(0x6fdde8, 3.2, 34, 0.28, 0.5, 1.2);
      rightLight.position.set(10, 9, 8);
      rightLight.target.position.set(4.5, 2.6, 0);
      scene.add(rightLight);
      scene.add(rightLight.target);

      const rearLight = new THREE.SpotLight(0xf6cf72, 2.6, 38, 0.24, 0.45, 1.1);
      rearLight.position.set(0, 8, -7);
      rearLight.target.position.set(0, 2.8, 2);
      scene.add(rearLight);
      scene.add(rearLight.target);

      const prizeLight = new THREE.SpotLight(0xffefb0, 1.9, 18, 0.2, 0.42, 1.1);
      prizeLight.position.set(0, 5.6, 1.2);
      prizeLight.target.position.set(0, 1.6, -0.8);
      scene.add(prizeLight);
      scene.add(prizeLight.target);

      const movingLeft = new THREE.SpotLight(0xff4e7a, 2.8, 42, 0.18, 0.45, 1.1);
      movingLeft.position.set(-12.5, 10.5, 7.5);
      movingLeft.target.position.set(-2.5, 2.8, 0.4);
      scene.add(movingLeft);
      scene.add(movingLeft.target);

      const movingRight = new THREE.SpotLight(0x5cdfff, 2.8, 42, 0.18, 0.45, 1.1);
      movingRight.position.set(12.5, 10.5, 7.5);
      movingRight.target.position.set(2.5, 2.8, 0.4);
      scene.add(movingRight);
      scene.add(movingRight.target);

      const floor = new THREE.Mesh(
        new THREE.CylinderGeometry(10.8, 12.2, 0.5, 80),
        new THREE.MeshStandardMaterial({ color: 0x6b1f24, roughness: 0.9, metalness: 0.1 })
      );
      floor.position.y = -0.1;
      scene.add(floor);

      const centerRunway = new THREE.Mesh(
        new THREE.CylinderGeometry(7.9, 8.5, 0.12, 60),
        new THREE.MeshStandardMaterial({ color: 0x98733a, roughness: 0.72, metalness: 0.12 })
      );
      centerRunway.position.y = 0.16;
      scene.add(centerRunway);

      const prizePlatform = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.08, 0.16, 40),
        new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.6, metalness: 0.18 })
      );
      prizePlatform.position.set(0, 0.2, -0.52);
      scene.add(prizePlatform);

      const backWall = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 15),
        new THREE.MeshStandardMaterial({ color: 0x260710, roughness: 0.92 })
      );
      backWall.position.set(0, 5.6, -5.2);
      scene.add(backWall);

      const glowBar = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 1.4),
        new THREE.MeshBasicMaterial({ color: 0xd09a2a, transparent: true, opacity: 0.04 })
      );
      glowBar.position.set(0, 9.7, -5.05);
      scene.add(glowBar);

      const bulbs = [];
      for (let i = 0; i < 18; i += 1) {
        const bulb = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 14, 14),
          new THREE.MeshBasicMaterial({ color: 0xffd36f })
        );
        bulb.position.set(-8.5 + i, 10.55, -4.72);
        scene.add(bulb);
        bulbs.push(bulb);
      }

      const doorSets = [0, 1, 2].map(function (index) {
        const set = createDoorSet(index);
        scene.add(set.root);
        return set;
      });

      const revealPanels = [0, 1, 2].map(function (index) {
        const group = new THREE.Group();
        group.position.set((index - 1) * 5.4, 2.3, -2.45);

        const panel = new THREE.Mesh(
          new THREE.PlaneGeometry(1.95, 3.25),
          new THREE.MeshStandardMaterial({
            color: 0x0f1418,
            roughness: 0.5,
            metalness: 0.08,
            transparent: true,
            opacity: 0.45
          })
        );
        group.add(panel);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.62, 0.07, 20, 60),
          new THREE.MeshStandardMaterial({ color: 0x48c8cd, emissive: 0x1f6b72, metalness: 0.45, roughness: 0.3 })
        );
        ring.position.z = 0.05;
        group.add(ring);

        const innerGlow = new THREE.Mesh(
          new THREE.CircleGeometry(0.46, 40),
          new THREE.MeshBasicMaterial({ color: 0xa8f0f4, transparent: true, opacity: 0.2 })
        );
        innerGlow.position.z = 0.06;
        group.add(innerGlow);

        const stand = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 1.5, 0.15),
          new THREE.MeshStandardMaterial({ color: 0x7a7a7a, roughness: 0.6 })
        );
        stand.position.set(0, -1.75, 0);
        group.add(stand);

        group.visible = false;
        scene.add(group);
        return group;
      });

      const car = makeCarMesh();
      car.position.set(0, 0.68, -0.48);
      car.visible = false;
      scene.add(car);

      sceneRef.current = {
        renderer: renderer,
        scene: scene,
        camera: camera,
        doorSets: doorSets,
        revealPanels: revealPanels,
        car: car,
        state: { phase: 0 },
        glowBar: glowBar,
        movingLeft: movingLeft,
        movingRight: movingRight,
        bulbs: bulbs
      };

      let frameId = 0;
      const animate = function () {
        const ctx = sceneRef.current;
        if (!ctx) return;

        ctx.state.phase += 0.01;
        const pulse = (Math.sin(ctx.state.phase * 1.6) + 1) * 0.5;
        ctx.glowBar.material.opacity = 0.04 + pulse * 0.03;

        ctx.movingLeft.position.x = -12.5 + Math.sin(ctx.state.phase * 0.7) * 2.2;
        ctx.movingLeft.target.position.x = -2.5 + Math.sin(ctx.state.phase) * 2.1;
        ctx.movingRight.position.x = 12.5 - Math.sin(ctx.state.phase * 0.7) * 2.2;
        ctx.movingRight.target.position.x = 2.5 - Math.sin(ctx.state.phase) * 2.1;

        ctx.bulbs.forEach(function (bulb, index) {
          const intensity = 0.55 + 0.45 * Math.sin(ctx.state.phase * 3 + index * 0.45);
          bulb.material.color.setRGB(0.95, 0.56 + intensity * 0.08, 0.14 + intensity * 0.06);
        });

        ctx.revealPanels.forEach(function (panel) {
          if (panel.visible) {
            panel.rotation.y += 0.01;
          } else {
            panel.rotation.y *= 0.9;
          }
        });

        ctx.doorSets.forEach(function (doorSet) {
          doorSet.hinge.rotation.y += (doorSet.targetRotation - doorSet.hinge.rotation.y) * 0.12;
        });

        if (ctx.car.visible) {
          ctx.car.rotation.y += 0.01;
          ctx.car.position.y = 0.4 + Math.sin(ctx.state.phase * 1.5) * 0.08;
        }

        ctx.renderer.render(ctx.scene, ctx.camera);
        frameId = requestAnimationFrame(animate);
      };
      animate();

      const handleResize = function () {
        camera.aspect = mount.clientWidth / mount.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(mount.clientWidth, mount.clientHeight);
      };
      window.addEventListener("resize", handleResize);

      return function () {
        cancelAnimationFrame(frameId);
        window.removeEventListener("resize", handleResize);
        renderer.dispose();
        if (mount.contains(renderer.domElement)) {
          mount.removeChild(renderer.domElement);
        }
        sceneRef.current = null;
      };
    }, []);

    useEffect(function () {
      const ctx = sceneRef.current;
      if (!ctx) return;

      ctx.doorSets.forEach(function (doorSet, index) {
        const isOpen = props.game.revealedDoor === index || (props.game.phase === "finished" && props.game.prizeDoor === index);
        doorSet.targetRotation = isOpen ? -2.5 : 0;
      });

      ctx.revealPanels.forEach(function (panel, index) {
        panel.visible = props.game.revealedDoor === index && props.game.phase !== "pick";
      });

      ctx.car.visible = props.game.phase === "finished";
      if (ctx.car.visible) {
        ctx.car.position.x = (props.game.prizeDoor - 1) * 5.4;
        ctx.car.position.z = -0.48;
      }
    }, [props.game]);

    return h("div", { ref: mountRef, className: "canvas-layer" });
  }

  function App() {
    const [game, setGame] = useState(createGame);
    const [stats, setStats] = useState({
      rounds: 0,
      totalStay: 0,
      totalSwitch: 0,
      stayWins: 0,
      switchWins: 0
    });
    const [showInfo, setShowInfo] = useState(false);

    function resetRound() {
      setGame(createGame());
    }

    function chooseDoor(door) {
      if (game.phase !== "pick") return;
      const revealedDoor = randomDoor([door, game.prizeDoor]);
      setGame(Object.assign({}, game, {
        phase: "decision",
        chosenDoor: door,
        revealedDoor: revealedDoor,
        message: "The host opens Door " + (revealedDoor + 1) + ". Do you stay with Door " + (door + 1) + ", or switch to the other closed door?"
      }));
    }

    function finishRound(action) {
      if (game.phase !== "decision") return;

      const finalChoice = action === "stay"
        ? game.chosenDoor
        : [0, 1, 2].find(function (door) {
            return door !== game.chosenDoor && door !== game.revealedDoor;
          });

      const won = finalChoice === game.prizeDoor;
      const verb = action === "stay" ? "stayed" : "switched";

      setGame(Object.assign({}, game, {
        phase: "finished",
        action: action,
        finalChoice: finalChoice,
        result: won ? "win" : "lose",
        message: won
          ? "You " + verb + " and won the car behind Door " + (game.prizeDoor + 1) + "."
          : "You " + verb + " and lost. The car was behind Door " + (game.prizeDoor + 1) + "."
      }));

      setStats(function (current) {
        const next = Object.assign({}, current, { rounds: current.rounds + 1 });
        if (action === "stay") {
          next.totalStay += 1;
          if (won) next.stayWins += 1;
        } else {
          next.totalSwitch += 1;
          if (won) next.switchWins += 1;
        }
        return next;
      });
    }

    function doorCaption(index) {
      if (game.phase === "pick") return "Tap to make your first choice";
      if (game.revealedDoor === index) return "Opened by host";
      if (game.phase === "finished" && game.prizeDoor === index) return "Prize door";
      if (game.phase !== "finished" && game.chosenDoor === index) return "Your first pick";
      if (game.phase === "finished" && game.finalChoice === index) return "Your final choice";
      return "Waiting";
    }

    const stayRate = stats.totalStay ? ((stats.stayWins / stats.totalStay) * 100).toFixed(1) : "0.0";
    const switchRate = stats.totalSwitch ? ((stats.switchWins / stats.totalSwitch) * 100).toFixed(1) : "0.0";
    const statusClass = "status" + (game.result === "win" ? " win" : game.result === "lose" ? " lose" : "");

    return h(
      "div",
      { className: "app" },
      h(SceneView, { game: game }),
      h(
        "div",
        { className: "hud" },
        h(
          "div",
          { className: "topbar" },
          h(
            "div",
            { className: "brand" },
            h("p", { className: "eyebrow" }, "3D gameshow demo"),
            h("h1", null, "Monty Hall Live"),
            h("p", null, "The doors are the whole stage. Pick one, watch the host reveal a losing door, then decide whether to stay or switch.")
          ),
          h(
            "button",
            {
              className: "info-button",
              type: "button",
              onClick: function () { setShowInfo(true); },
              "aria-label": "How this works"
            },
            "i"
          )
        ),
        h(
          "div",
          { className: "status-wrap" },
          h(
            "div",
            { className: statusClass },
            h("strong", null, "Host:"),
            " ",
            game.message
          )
        ),
        h(
          "div",
          { className: "action-stage" },
          game.phase === "decision"
            ? [
                h(
                  "div",
                  { key: "banner", className: "decision-banner" },
                  h("strong", null, "Decision time: "),
                  "Stay with your first pick or switch to the only other closed door."
                ),
                h(
                  "div",
                  { key: "actions", className: "decision-actions" },
                  h("button", { type: "button", className: "pill", onClick: function () { finishRound("stay"); } }, "Stay"),
                  h("button", { type: "button", className: "pill alt", onClick: function () { finishRound("switch"); } }, "Switch")
                ),
                h(
                  "div",
                  { key: "round", className: "round-actions" },
                  h("button", { type: "button", className: "pill alt", onClick: resetRound }, "New Round")
                )
              ]
            : null,
          h(
            "div",
            { className: "door-actions" },
            [0, 1, 2].map(function (door) {
              return h(
                "button",
                {
                  key: door,
                  type: "button",
                  className: "door-btn",
                  onClick: function () { chooseDoor(door); },
                  disabled: game.phase !== "pick"
                },
                h("span", { className: "door-title" }, "Select Door " + (door + 1)),
                h("span", { className: "door-caption" }, doorCaption(door))
              );
            })
          )
        ),
        h(
          "div",
          { className: "bottom-bar" },
          h(
            "div",
            { className: "control-panel" },
            game.phase !== "decision"
              ? h("button", { type: "button", className: "pill alt", onClick: resetRound }, "New Round")
              : null,
            h(
              "div",
              { className: "stats" },
              h("div", { className: "stat-chip" }, h("strong", null, String(stats.rounds)), h("span", null, "Rounds")),
              h("div", { className: "stat-chip" }, h("strong", null, stayRate + "%"), h("span", null, "Stay wins")),
              h("div", { className: "stat-chip" }, h("strong", null, switchRate + "%"), h("span", null, "Switch wins"))
            )
          )
        ),
        showInfo ? h(
          "div",
          {
            className: "modal-backdrop",
            onClick: function () { setShowInfo(false); }
          },
          h(
            "div",
            {
              className: "modal",
              onClick: function (event) { event.stopPropagation(); }
            },
            h("h2", null, "How the game works"),
            h("p", null, "Monty Hall feels tricky because the host changes the situation after your first choice. The key is that the host always opens one losing door and never opens the prize door."),
            h(
              "ol",
              null,
              h("li", null, "Pick any door as your first guess."),
              h("li", null, "The host opens one different door that does not hide the car."),
              h("li", null, "You now choose: stay with your first door, or switch to the only other closed door."),
              h("li", null, "Switching wins about two-thirds of the time, while staying wins about one-third.")
            ),
            h("p", null, "This demo is for teaching the idea visually. The main assignment still comes from the simulation and performance measurements."),
            h("div", { className: "close-row" }, h("button", { type: "button", className: "pill", onClick: function () { setShowInfo(false); } }, "Close"))
          )
        ) : null
      )
    );
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(App));
}());
