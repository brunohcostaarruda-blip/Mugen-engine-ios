#pragma once
#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>
namespace fwe {
struct Vec2 { float x{}; float y{}; };
struct FighterState {
  Vec2 position{}; Vec2 velocity{}; std::int32_t stateNumber{0};
  std::int32_t animationNumber{0}; std::int32_t facing{1};
  std::int32_t life{1000}; bool grounded{true};
};
struct Diagnostic { std::string file; std::string message; std::size_t line{}; };
class Engine {
public:
  static constexpr std::uint32_t kSimulationRate = 60;
  void reset();
  void step();
  const FighterState& player(std::size_t index) const;
private:
  std::vector<FighterState> fighters_ = std::vector<FighterState>(2);
  std::uint64_t frame_{0};
};
}
